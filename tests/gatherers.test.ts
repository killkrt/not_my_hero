import { describe, expect, it } from 'vitest';
import { createWorld, zoneTypeAt } from '../src/simulation';
import type { Building, BuildingType, WorldState } from '../src/simulation';
import { advance, advanceUntil, campOf, cellsWithinWalk, distanceTo, metresBetween, noNeeds, noNight, paint, smallMap, workersOf } from './helpers';

// With seed 5 there are a wood and some berry bushes close to the Camp of the small map.

/** Every Building of a type, finished or not. */
function allOf(state: WorldState, type: BuildingType): Building[] {
  return state.buildings.filter((building) => building.type === type);
}

/** Every gatherer's hut, finished or not. */
function hutsOf(state: WorldState): Building[] {
  return allOf(state, 'gatherersHut');
}

function finishedHutsOf(state: WorldState): Building[] {
  return hutsOf(state).filter((hut) => hut.progress === 1);
}

describe("where a gatherer's hut is started", () => {
  it('is in a Foraging Zone, when the People is short of food', () => {
    const world = createWorld(5, { map: smallMap, clock: noNight, camp: { startingBerries: 10 } });
    const { state } = world;
    paint(world, 'foraging', 60);

    advanceUntil(world, 6000, () => finishedHutsOf(state).length > 0);

    const [hut] = hutsOf(state);
    expect(zoneTypeAt(state, hut.x, hut.y)).toBe('foraging');
    expect(hut.woodCost).toBe(8);
    expect(hut.jobPlaces).toBe(4);
    expect(hut.room).toBe(0);
  });

  it('is nowhere when there is no Foraging Zone', () => {
    const world = createWorld(5, { map: smallMap, clock: noNight, camp: { startingBerries: 0 } });
    paint(world, 'housing', 40);
    advance(world, 4800);
    expect(hutsOf(world.state)).toEqual([]);
  });

  it('depends on the Berries at the Camp for each Villager', () => {
    const isStarted = (startingBerries: number, startingCount: number) => {
      const world = createWorld(5, {
        map: smallMap,
        clock: noNight,
        needs: noNeeds,
        camp: { startingBerries },
        villagers: { startingCount },
        shortages: { berriesWantedPerVillager: 3 },
      });
      paint(world, 'foraging', 60);
      advance(world, 100);
      return hutsOf(world.state).length > 0;
    };
    expect(isStarted(30, 10)).toBe(false);
    expect(isStarted(29, 10)).toBe(true);
    // The same stock is not enough for more Villagers.
    expect(isStarted(30, 11)).toBe(true);
  });
});

/** All the Berries that were picked and not eaten yet: in the Buildings and in the hands of the Villagers. */
function berriesOf(state: WorldState): number {
  const stored = state.buildings.reduce((sum, { resources }) => sum + resources.berries, 0);
  return stored + state.villagers.filter((villager) => villager.carrying === 'berries').length;
}

/** Berries on each bush, by position in the list of the state. */
function berriesOnBushes(state: WorldState): number[] {
  return state.berryBushes.map((bush) => bush.berries);
}

describe('a gatherer', () => {
  it('picks one unit of Berries from the nearest bush that has some, and carries it to the hut', () => {
    const workRadius = 60;
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingBerries: 0 },
      buildings: {
        gatherersHut: { woodCost: 0, workSeconds: 5, jobPlaces: 1, workRadius, gatherSeconds: 5 },
      },
      construction: { daysBetweenHuts: 100 },
      plants: { berriesPerBush: 3, bushRefillSeconds: 100_000 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    const [hut] = hutsOf(state);
    const [gatherer] = workersOf(state, hut);
    expect(state.berryBushes.every((bush) => bush.berries === 3)).toBe(true);

    const bushesPickedFrom = new Set<number>();
    let picked = 0;
    let delivered = 0;
    let stepsSinceTheLast = 0;
    for (let step = 0; step < 9000; step++) {
      const onBushes = berriesOnBushes(state);
      const berriesBefore = berriesOf(state);
      const carriedBefore = gatherer.carrying;
      world.advance();
      stepsSinceTheLast += 1;

      const pickedFrom = state.berryBushes.filter((bush, index) => bush.berries !== onBushes[index]);
      if (pickedFrom.length > 0) {
        expect(pickedFrom.length).toBe(1);
        const [bush] = pickedFrom;
        expect(bush.berries).toBe(onBushes[state.berryBushes.indexOf(bush)] - 1);
        expect(gatherer.activity).toBe('work');
        expect(metresBetween(gatherer, bush)).toBeLessThan(2.5);
        expect(carriedBefore).toBeNull();
        expect(gatherer.carrying).toBe('berries');
        // No other bush with Berries is nearer to the hut.
        const withBerries = state.berryBushes.filter((_, index) => onBushes[index] > 0);
        const nearest = Math.min(...withBerries.map((other) => metresBetween(hut, other)));
        expect(metresBetween(hut, bush)).toBe(nearest);
        expect(nearest).toBeLessThanOrEqual(workRadius);
        // Picking takes 5 s, and the walk comes on top.
        expect(stepsSinceTheLast).toBeGreaterThanOrEqual(50);
        stepsSinceTheLast = 0;
        bushesPickedFrom.add(bush.id);
        picked += 1;
      }
      // What leaves the bush is in somebody's hands or in a Building: none gets lost.
      expect(berriesOf(state)).toBe(berriesBefore + pickedFrom.length);
      if (carriedBefore && !gatherer.carrying) {
        expect(distanceTo(hut, gatherer)).toBeLessThan(4);
        delivered += 1;
      }
    }

    expect(picked).toBeGreaterThan(5);
    expect(delivered).toBeGreaterThanOrEqual(picked - 1);
    // The first bush was emptied, and the gatherer went on with the next.
    expect(bushesPickedFrom.size).toBeGreaterThan(1);
  });

  it('shares a bush with the others as long as there are Berries for them all', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingBerries: 0 },
      buildings: { gatherersHut: { woodCost: 0, workSeconds: 5, jobPlaces: 4 } },
      plants: { berriesPerBush: 6, bushRefillSeconds: 100_000 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);

    const emptied: number[] = [];
    for (let step = 0; step < 6000; step++) {
      world.advance();
      for (const bush of state.berryBushes) {
        expect(bush.berries).toBeGreaterThanOrEqual(0);
        if (bush.berries === 0 && !emptied.includes(bush.id)) emptied.push(bush.id);
      }
      // One bush is emptied after another: at most the next one is begun meanwhile.
      const begun = state.berryBushes.filter((bush) => bush.berries > 0 && bush.berries < 6);
      expect(begun.length).toBeLessThanOrEqual(2);
    }
    expect(emptied.length).toBeGreaterThan(0);
  });
});

describe('an empty berry bush', () => {
  it('is full again after the time in the settings', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingBerries: 0 },
      buildings: { gatherersHut: { woodCost: 0, workSeconds: 5, gatherSeconds: 2 } },
      plants: { berriesPerBush: 2, bushRefillSeconds: 90 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);

    /** The step at which each empty bush lost its last Berries, by bush id. */
    const emptySince = new Map<number, number>();
    let refilled = 0;
    for (let step = 0; step < 9000; step++) {
      const before = berriesOnBushes(state);
      const listBefore = state.berryBushes;
      world.advance();
      let hasChanged = false;
      state.berryBushes.forEach((bush, index) => {
        if (bush.berries !== before[index]) hasChanged = true;
        if (bush.berries > before[index]) {
          expect(before[index]).toBe(0);
          expect(bush.berries).toBe(2);
          expect(state.step - emptySince.get(bush.id)!).toBe(900);
          emptySince.delete(bush.id);
          refilled += 1;
        } else if (bush.berries === 0 && before[index] > 0) {
          emptySince.set(bush.id, state.step);
        }
      });
      // The list is another one exactly when something about the bushes has changed.
      expect(state.berryBushes !== listBefore).toBe(hasChanged);
      for (const since of emptySince.values()) expect(state.step - since).toBeLessThan(900);
    }
    expect(refilled).toBeGreaterThan(3);
  });
});

describe("the spot of a gatherer's hut", () => {
  it('is better the closer it is to berry bushes', () => {
    /** Metres from the hut to the nearest bush. */
    const metresToBush = (seed: number, nearHarvest: number) => {
      const world = createWorld(seed, {
        map: smallMap,
        clock: noNight,
        camp: { startingBerries: 0 },
        buildings: { gatherersHut: { site: { nearHarvest } } },
      });
      paint(world, 'foraging', 80);
      world.advance();
      const [hut] = hutsOf(world.state);
      return Math.min(...world.state.berryBushes.map((bush) => metresBetween(hut, bush)));
    };
    const seeds = [2, 3, 5, 8, 11, 18];
    const total = (nearHarvest: number) => seeds.reduce((sum, seed) => sum + metresToBush(seed, nearHarvest), 0);

    expect(total(3)).toBeLessThan(0.7 * total(0));
  });
});

describe('berry bushes that stand behind the water', () => {
  it.each([34, 73, 102])('are left alone, and the gatherers go on with the others (seed %i)', (seed) => {
    const workRadius = 70;
    const world = createWorld(seed, {
      // More water than usual, bushes all over what land there is, and a hut that may stand far from the Camp.
      map: { ...smallMap, meanHeight: 1.5, hillHeight: 14, hillWidth: 110, berryBushesPerSquareKm: 2000 },
      clock: noNight,
      needs: noNeeds,
      camp: { startingBerries: 0 },
      buildings: { gatherersHut: { woodCost: 0, workSeconds: 5, workRadius, gatherSeconds: 1, site: { nearCamp: 0 } } },
      plants: { berriesPerBush: 1, bushRefillSeconds: 100_000 },
    });
    const { state } = world;
    paint(world, 'foraging', 120);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    const [hut] = hutsOf(state);
    const [gatherer] = workersOf(state, hut);
    // A little more than the work radius, for the cells at its edge.
    const reached = cellsWithinWalk(state, gatherer, hut, workRadius + 2);
    const behindTheWater = state.berryBushes.filter(
      (bush) =>
        metresBetween(hut, bush) < workRadius && !reached.has(Math.floor(bush.y) * state.terrain.size + Math.floor(bush.x)),
    );
    expect(behindTheWater.length).toBeGreaterThan(0);

    advance(world, 9000);

    expect(state.berryBushes.filter((bush) => bush.berries === 0).length).toBeGreaterThan(10);
    for (const bush of behindTheWater) expect(bush.berries).toBe(1);
  });
});

describe("the Job places of a gatherer's hut", () => {
  it.each([2, 3, 5])('are all taken before another hut is started, and no two rise at once (seed %i)', (seed) => {
    const world = createWorld(seed, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 20 },
      camp: { startingWood: 60 },
      shortages: { woodWanted: 0, berriesWantedPerVillager: 1000 },
      buildings: { gatherersHut: { woodCost: 3, workSeconds: 20, jobPlaces: 2 } },
      construction: { daysBetweenHuts: 0 },
    });
    const { state } = world;
    paint(world, 'foraging', 70);

    let started = 0;
    for (let step = 0; step < 6000; step++) {
      const before = [...hutsOf(state)];
      const couldStart = before.every((hut) => hut.progress === 1 && workersOf(state, hut).length === 2);
      world.advance();
      if (hutsOf(state).length === before.length) continue;
      expect(hutsOf(state).length).toBe(before.length + 1);
      expect(couldStart).toBe(true);
      started += 1;
    }
    expect(started).toBeGreaterThan(2);
  });
});

/** The huts in the order they were started, by type. */
function hutTypesOf(state: WorldState): BuildingType[] {
  return state.buildings.map((building) => building.type).filter((type) => type !== 'camp' && type !== 'home');
}

describe('a People short of both Wood and food', () => {
  /** Runs until both huts stand, and tells which was started and which was finished first. */
  const run = (startingWood: number, startingBerries: number, woodWanted: number) => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      camp: { startingWood, startingBerries },
      shortages: { woodWanted, berriesWantedPerVillager: 4 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 100, () => hutTypesOf(state).length > 0);
    const [started] = hutTypesOf(state);
    const isFinished = (type: BuildingType) => allOf(state, type).some((hut) => hut.progress === 1);
    advanceUntil(world, 20_000, () => isFinished('woodcuttersHut') || isFinished('gatherersHut'));
    const finished = isFinished('woodcuttersHut') ? 'woodcuttersHut' : 'gatherersHut';
    advanceUntil(world, 20_000, () => isFinished('woodcuttersHut') && isFinished('gatherersHut'));
    return { started, finished };
  };

  it('answers the more urgent shortage first, and has both huts in the end', () => {
    // A quarter of the Wood is missing, and all the food.
    expect(run(30, 0, 40).started).toBe('gatherersHut');
    // A quarter of the Wood is missing, and a tenth of the food.
    expect(run(30, 36, 40).started).toBe('woodcuttersHut');
  });

  it('answers its hunger first when both are missing, however much Wood the Homes want', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: { startingLevelMax: 1 },
      camp: { startingWood: 0, startingBerries: 0 },
    });
    const { state } = world;
    paint(world, 'housing', 25, 0, 25);
    advanceUntil(world, 100, () => allOf(state, 'home').length === 3);
    paint(world, 'foraging', 60, 0, -30);
    advanceUntil(world, 100, () => hutTypesOf(state).length > 0);
    expect(hutTypesOf(state)).toEqual(['gatherersHut']);
  });

  it('has both huts in the end also when the Camp has not Wood enough for both, or none at all', () => {
    // Food is the more urgent shortage, so the gatherer's hut may take the last Wood.
    expect(run(15, 0, 20).started).toBe('gatherersHut');
    expect(run(8, 0, 20).started).toBe('gatherersHut');
    // Also when so little Wood is wanted that there is no shortage at first.
    expect(run(8, 0, 5).started).toBe('gatherersHut');
    // Both are free when there is no Wood at all.
    expect(run(0, 0, 20).finished).toBe('woodcuttersHut');
  });

  it.each([2, 5, 7, 19])('is fed by a Foraging Zone with bushes but no trees, on the Wood the Homes have left (seed %i)', (seed) => {
    // No spot has as many trees as that: it is as if there were none.
    const world = createWorld(seed, { buildings: { woodcuttersHut: { plantsNeeded: 100_000 } } });
    const { state } = world;
    paint(world, 'foraging', 60);
    paint(world, 'housing', 22, 25, 0);
    for (let step = 0; step < 2400 * 10; step++) {
      world.advance();
      if (state.villagers.some((villager) => villager.starving)) throw new Error(`somebody starves at step ${step}`);
    }
    expect(finishedHutsOf(state).length).toBeGreaterThan(0);
    expect(allOf(state, 'woodcuttersHut')).toEqual([]);
    expect(state.villagers.every((villager) => villager.home !== null)).toBe(true);
    // The starting Berries are long gone by now.
    expect(campOf(state).resources.berries).toBeGreaterThan(0);
  });
});

describe("the first gatherer's hut", () => {
  /** As if the Foraging Zone had bushes and no tree at all: no spot has as many trees as that. */
  const noTrees = { plantsNeeded: 100_000 } as const;

  it('is built without Wood when Wood is lacking, and is the only free one', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 0, startingBerries: 0 },
      shortages: { berriesWantedPerVillager: 1000 },
      buildings: { woodcuttersHut: noTrees },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 100, () => hutsOf(state).length > 0);
    const startedAt = state.step;
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    expect(hutsOf(state)[0].woodCost).toBe(0);
    // It still takes the building time: 60 s of work, at most three builders at once.
    expect(state.step - startedAt).toBeGreaterThanOrEqual(200);

    // Food stays short, so a second one is started. No Wood ever comes, and it waits for it.
    advanceUntil(world, 6000, () => hutsOf(state).length === 2);
    advance(world, 6000);
    expect(hutsOf(state)[1].woodCost).toBe(8);
    expect(hutsOf(state)[1].progress).toBe(0);
  });

  it('leaves the Wood of the Camp alone when there is too little of it', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 5, startingBerries: 0 },
      buildings: { woodcuttersHut: noTrees },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    expect(hutsOf(state)[0].woodCost).toBe(0);
    expect(campOf(state).resources.wood).toBe(5);
  });

  it('costs its Wood when the Camp has enough', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 8, startingBerries: 0 },
      buildings: { woodcuttersHut: noTrees },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 6000, () => finishedHutsOf(state).length > 0);
    expect(hutsOf(state)[0].woodCost).toBe(8);
    expect(campOf(state).resources.wood).toBe(0);
  });

  it.each([2, 3, 5, 8])('ends the starving where there are bushes but no trees, and no Wood at all (seed %i)', (seed) => {
    const world = createWorld(seed, {
      camp: { startingWood: 0, startingBerries: 0 },
      buildings: { woodcuttersHut: noTrees },
    });
    const { state } = world;
    advanceUntil(world, 2400 * 4, () => state.villagers.every((villager) => villager.starving));
    paint(world, 'foraging', 90);
    advanceUntil(world, 2400 * 15, () => state.villagers.every((villager) => !villager.starving));
    advance(world, 2400 * 2);

    // One hut is all this People will ever have, and nobody starves any more.
    for (let step = 0; step < 2400 * 5; step++) {
      world.advance();
      if (state.villagers.some((villager) => villager.starving)) throw new Error(`somebody starves at step ${step}`);
    }
    expect(finishedHutsOf(state).length).toBe(1);
  });
});

describe('the Berries in a hut', () => {
  it('are carried to the Camp by Laborers, one unit at a time', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingBerries: 0 },
      buildings: { gatherersHut: { woodCost: 0, workSeconds: 5 } },
      construction: { daysBetweenHuts: 100 },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    const [hut] = hutsOf(state);

    let deliveries = 0;
    for (let step = 0; step < 6000; step++) {
      const carriedBefore = state.villagers.map((villager) => villager.carrying);
      const campBefore = camp.resources.berries;
      world.advance();

      let delivered = 0;
      state.villagers.forEach((villager, index) => {
        // What the gatherers bring to the hut is their work, not hauling.
        if (villager.activity !== 'haul' || villager.carrying === carriedBefore[index]) return;
        // Only Laborers set off with something. One that has found a Job on the way still delivers it.
        if (villager.carrying) expect(villager.job).toBeNull();
        expect(distanceTo(villager.carrying ? hut : camp, villager)).toBeLessThan(4);
        if (!villager.carrying) delivered += 1;
      });
      expect(camp.resources.berries).toBe(campBefore + delivered);
      expect(hut.resources.berries).toBeGreaterThanOrEqual(0);
      deliveries += delivered;
    }
    expect(deliveries).toBeGreaterThan(5);
  });
});

describe('Laborers with both Wood and Berries to carry to the Camp', () => {
  it('take first what the People is shortest of', () => {
    const quick = { woodCost: 0, workSeconds: 5, jobPlaces: 4, gatherSeconds: 1 };
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      // Hardly any Wood is missing, but all the food, and it stays short for as long as this runs.
      camp: { startingWood: 900, startingBerries: 0 },
      shortages: { woodWanted: 1000, berriesWantedPerVillager: 100 },
      buildings: { woodcuttersHut: quick, gatherersHut: { ...quick, gatherSeconds: 30 } },
      plants: { berriesPerBush: 100 },
      // Nobody leaves its hut to help them.
      jobs: { daysInSameWork: 100 },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);
    const isFinished = (type: BuildingType) => allOf(state, type).some((hut) => hut.progress === 1);
    advanceUntil(world, 6000, () => isFinished('woodcuttersHut') && isFinished('gatherersHut'));

    const { wood, berries } = camp.resources;
    advance(world, 6000);
    // Two Laborers cannot keep up with eight others, and most of what waits is Wood: it is the Wood that is left waiting.
    expect(state.villagers.filter((villager) => villager.job === null).length).toBe(2);
    expect(camp.resources.berries - berries).toBeGreaterThan(5);
    expect(camp.resources.wood - wood).toBeLessThan((camp.resources.berries - berries) / 2);
  });
});

describe('a People short of food', () => {
  it.each([1, 3, 4])('builds a hut in its Foraging Zone, works there, and has more Berries Day after Day (seed %i)', (seed) => {
    const world = createWorld(seed, { camp: { startingBerries: 15 } });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);

    const berriesAtTheEndOfDay: number[] = [];
    for (let day = 1; day <= 8; day++) {
      advance(world, 2400);
      berriesAtTheEndOfDay.push(camp.resources.berries);
    }

    expect(finishedHutsOf(state).length).toBeGreaterThanOrEqual(1);
    expect(workersOf(state, finishedHutsOf(state)[0]).length).toBeGreaterThan(0);
    // Everybody eats from the Camp meanwhile, and still there is more and more of it.
    expect(berriesAtTheEndOfDay[7]).toBeGreaterThan(berriesAtTheEndOfDay[3]);
  });

  it.each([3, 4, 5, 8])('builds the hut also when it is starving, and stops starving when the food arrives (seed %i)', (seed) => {
    const world = createWorld(seed, { camp: { startingBerries: 0 } });
    const { state } = world;
    const starving = () => state.villagers.filter((villager) => villager.starving).length;
    advanceUntil(world, 2400 * 3, () => starving() === state.villagers.length);
    expect(allOf(state, 'gatherersHut')).toEqual([]);

    paint(world, 'foraging', 60);
    // It takes a while: everybody walks and works at half the pace, and the first Berries are eaten at once.
    advance(world, 2400 * 12);

    expect(finishedHutsOf(state).length).toBeGreaterThan(0);
    expect(state.villagers.length).toBe(10);
    // From then on there is always food enough.
    for (let step = 0; step < 2400 * 2; step++) {
      world.advance();
      expect(starving()).toBe(0);
    }
  });
});

describe('a People with gatherers and woodcutters', () => {
  it.each([1, 3, 4])('feeds itself long after the starting Berries are gone, with Laborers left to carry them (seed %i)', (seed) => {
    const world = createWorld(seed);
    const { state } = world;
    paint(world, 'foraging', 60);
    paint(world, 'housing', 22, 25, 0);
    for (let step = 0; step < 2400 * 10; step++) {
      world.advance();
      if (state.villagers.some((villager) => villager.starving)) throw new Error(`somebody starves at step ${step}`);
    }
    expect(state.villagers.filter((villager) => villager.job === null).length).toBeGreaterThanOrEqual(4);
  });

  it('does exactly the same for the same seed and the same Interventions at the same steps', () => {
    const run = () => {
      const world = createWorld(5, {
        map: smallMap,
        clock: { dayLengthSeconds: 60, nightLengthSeconds: 20 },
        camp: { startingBerries: 10 },
        plants: { berriesPerBush: 3, bushRefillSeconds: 60 },
      });
      advance(world, 50);
      paint(world, 'foraging', 60);
      paint(world, 'housing', 20, 25, 0);
      advance(world, 6000);
      return world.state;
    };
    const first = run();
    const second = run();

    expect(finishedHutsOf(first).length).toBeGreaterThan(0);
    expect(second.buildings).toEqual(first.buildings);
    expect(second.villagers).toEqual(first.villagers);
    expect(second.berryBushes).toEqual(first.berryBushes);
  });
});
