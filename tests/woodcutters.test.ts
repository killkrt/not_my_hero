import { describe, expect, it } from 'vitest';
import { createWorld, zoneTypeAt } from '../src/simulation';
import type { Building, World, WorldState, ZoneType } from '../src/simulation';

/** A small map, with 0.1 s per step. With seed 5 there is a wood close to the Camp. */
const smallMap = { size: 256 } as const;
const noNight = { dayLengthSeconds: 240, nightLengthSeconds: 0 } as const;
const noNeeds = { startingLevelMax: 0, hungerPerSecond: 0, tirednessPerSecond: 0 } as const;

function campOf(state: WorldState): Building {
  const camp = state.buildings.find((building) => building.type === 'camp');
  if (!camp) throw new Error('this world has no Camp');
  return camp;
}

/** Every woodcutter's hut, finished or not. */
function hutsOf(state: WorldState): Building[] {
  return state.buildings.filter((building) => building.type === 'woodcuttersHut');
}

function finishedHutsOf(state: WorldState): Building[] {
  return hutsOf(state).filter((hut) => hut.progress === 1);
}

function advance(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) world.advance();
}

/** Advance until something is true. Fails when it takes more than `maxSteps`. */
function advanceUntil(world: World, maxSteps: number, isDone: () => boolean): void {
  for (let step = 0; step < maxSteps; step++) {
    if (isDone()) return;
    world.advance();
  }
  if (!isDone()) throw new Error(`still waiting after ${maxSteps} steps`);
}

/** Paint a Zone centred `east` and `south` metres from the Camp. */
function paint(world: World, zoneType: ZoneType, radius: number, east = 0, south = 0): void {
  const camp = campOf(world.state);
  world.submit({ kind: 'paintZone', x: camp.x + east, y: camp.y + south, radius, zoneType });
}

describe("where a woodcutter's hut is started", () => {
  it('is in a Foraging Zone, when the People is short of Wood', () => {
    const world = createWorld(5, { map: smallMap, clock: noNight, camp: { startingWood: 10 }, shortages: { woodWanted: 20 } });
    const { state } = world;
    paint(world, 'foraging', 60);

    advanceUntil(world, 6000, () => finishedHutsOf(state).length > 0);

    const [hut] = hutsOf(state);
    expect(zoneTypeAt(state, hut.x, hut.y)).toBe('foraging');
    expect(hut.woodCost).toBe(8);
    expect(hut.jobPlaces).toBe(2);
    expect(hut.room).toBe(0);
  });

  it('is nowhere when there is no Foraging Zone', () => {
    const world = createWorld(5, { map: smallMap, clock: noNight, camp: { startingWood: 10 }, shortages: { woodWanted: 20 } });
    // A Housing Zone is no permission to build a hut.
    paint(world, 'housing', 40);

    for (let step = 0; step < 2400 * 2; step++) {
      world.advance();
      if (hutsOf(world.state).length > 0) throw new Error(`a hut was started at step ${step}`);
    }
  });

  it('is nowhere while there is Wood enough for the Building Sites and some to spare', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      camp: { startingWood: 30 },
      shortages: { woodWanted: 20 },
      buildings: { home: { woodCost: 11, room: 10 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advance(world, 1000);
    expect(hutsOf(state)).toEqual([]);

    // One Home for all 10 Villagers. The 11 Wood it needs leave 19 of the 30: one less than wanted.
    paint(world, 'housing', 14, 25, 0);
    advance(world, 100);
    expect(state.buildings.filter((building) => building.type === 'home').length).toBe(1);
    expect(hutsOf(state).length).toBe(1);
  });
});

/** How many trees stand at most `radius` metres from a position. */
function treesAround({ trees }: WorldState, { x, y }: { x: number; y: number }, radius: number): number {
  return trees.filter((tree) => Math.hypot(tree.x - x, tree.y - y) <= radius).length;
}

describe("the spot of a woodcutter's hut", () => {
  it('is better the more trees it has close by', () => {
    const treesNearHut = (seed: number, nearHarvest: number) => {
      const world = createWorld(seed, {
        map: smallMap,
        clock: noNight,
        shortages: { woodWanted: 100 },
        buildings: { woodcuttersHut: { workRadius: 20, site: { nearHarvest } } },
      });
      paint(world, 'foraging', 80);
      world.advance();
      return treesAround(world.state, hutsOf(world.state)[0], 20);
    };
    const seeds = [2, 3, 5, 8, 11, 18];
    const total = (nearHarvest: number) => seeds.reduce((sum, seed) => sum + treesNearHut(seed, nearHarvest), 0);

    expect(total(3)).toBeGreaterThan(1.5 * total(0));
  });

  it('always has enough trees to fell within the work radius: a Foraging Zone with too few gets no hut', () => {
    const start = (plantsNeeded: number) => {
      const world = createWorld(5, {
        map: smallMap,
        clock: noNight,
        shortages: { woodWanted: 100 },
        buildings: { woodcuttersHut: { workRadius: 10, plantsNeeded } },
      });
      paint(world, 'foraging', 40);
      advance(world, 100);
      return world.state;
    };

    const state = start(6);
    expect(treesAround(state, hutsOf(state)[0], 10)).toBeGreaterThanOrEqual(6);
    // No spot of this Zone has as many trees as that.
    expect(hutsOf(start(200))).toEqual([]);
  });
});

/** The Villagers whose Job is in a hut. */
function workersOf(state: WorldState, hut: Building) {
  return state.villagers.filter((villager) => villager.job === hut.id);
}

describe('the Jobs of a hut', () => {
  it('are taken by Villagers without one as soon as it is finished, and kept', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: { dayLengthSeconds: 120, nightLengthSeconds: 40 },
      shortages: { woodWanted: 100 },
      buildings: { woodcuttersHut: { woodCost: 2, workSeconds: 10, jobPlaces: 3, workerShare: 0.3 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);

    advanceUntil(world, 3000, () => {
      if (finishedHutsOf(state).length === 0) expect(state.villagers.every((villager) => villager.job === null)).toBe(true);
      return finishedHutsOf(state).length > 0;
    });
    const workers = workersOf(state, hutsOf(state)[0]);
    expect(workers.length).toBe(3);

    for (let step = 0; step < 1200 * 3; step++) {
      world.advance();
      expect(workersOf(state, hutsOf(state)[0])).toEqual(workers);
    }
  });

  it('never leave the People without Laborers, however many huts it wants', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      camp: { startingWood: 100 },
      shortages: { woodWanted: 10_000, berriesWantedPerVillager: 0 },
      buildings: { woodcuttersHut: { woodCost: 1, workSeconds: 5, jobPlaces: 2, workerShare: 0.6 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);

    advance(world, 8000);

    // 4 of the 10 Villagers stay Laborers, so there is work for three huts of 2 and no reason for a fourth.
    expect(state.villagers.filter((villager) => villager.job === null).length).toBe(4);
    expect(hutsOf(state).length).toBe(3);
  });

  it.each([2, 3, 5])('are all taken before another hut is started, and no two rise at once (seed %i)', (seed) => {
    const world = createWorld(seed, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 20 },
      shortages: { woodWanted: 10_000 },
      buildings: { woodcuttersHut: { woodCost: 3, workSeconds: 20, jobPlaces: 2, workerShare: 0.6 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);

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

/** How far a position is from the edge of a Building's footprint, in metres. 0 when inside. */
function distanceTo(building: Building, { x, y }: { x: number; y: number }): number {
  const dx = x - building.x;
  const dy = y - building.y;
  const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
  const across = -dx * Math.sin(building.rotation) + dy * Math.cos(building.rotation);
  return Math.hypot(
    Math.max(Math.abs(along) - building.width / 2, 0),
    Math.max(Math.abs(across) - building.depth / 2, 0),
  );
}

function metresBetween(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** All the Wood of the People: in its Buildings and in the hands of its Villagers. */
function woodOf(state: WorldState): number {
  const stored = state.buildings.reduce((sum, { resources }) => sum + resources.wood, 0);
  return stored + state.villagers.filter((villager) => villager.carrying === 'wood').length;
}

describe('a woodcutter', () => {
  it('fells the tree nearest to its hut, time after time, and carries one unit of Wood to the hut each time', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      shortages: { woodWanted: 100 },
      buildings: { woodcuttersHut: { woodCost: 0, workSeconds: 5, jobPlaces: 1, workRadius: 30, gatherSeconds: 5, workerShare: 0.1 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    const [hut] = hutsOf(state);
    const [woodcutter] = workersOf(state, hut);

    let felled = 0;
    let delivered = 0;
    let stepsSinceTheLast = 0;
    for (let step = 0; step < 6000; step++) {
      const treesBefore = state.trees;
      const woodBefore = woodOf(state);
      const carriedBefore = woodcutter.carrying;
      world.advance();
      stepsSinceTheLast += 1;

      const gone = treesBefore.filter((tree) => !state.trees.includes(tree));
      if (gone.length > 0) {
        expect(gone.length).toBe(1);
        const [tree] = gone;
        // The woodcutter stands beside it, and now holds its Wood.
        expect(woodcutter.activity).toBe('work');
        expect(metresBetween(woodcutter, tree)).toBeLessThan(2.5);
        expect(carriedBefore).toBeNull();
        expect(woodcutter.carrying).toBe('wood');
        // No other tree is nearer to the hut, and this one is within its work radius.
        const nearest = Math.min(...treesBefore.map((other) => metresBetween(hut, other)));
        expect(metresBetween(hut, tree)).toBe(nearest);
        expect(nearest).toBeLessThanOrEqual(30);
        // Felling takes 5 s, and the walk comes on top.
        expect(stepsSinceTheLast).toBeGreaterThanOrEqual(50);
        stepsSinceTheLast = 0;
        felled += 1;
      }
      // One tree, one unit of Wood: none comes from anywhere else, and none gets lost.
      expect(woodOf(state)).toBe(woodBefore + gone.length);
      if (carriedBefore && !woodcutter.carrying) {
        expect(distanceTo(hut, woodcutter)).toBeLessThan(4);
        delivered += 1;
      }
    }

    expect(felled).toBeGreaterThan(5);
    expect(delivered).toBeGreaterThanOrEqual(felled - 1);
  });
});

describe('the Wood in a hut', () => {
  it('is carried to the Camp by Laborers, one unit at a time', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 0 },
      shortages: { woodWanted: 100 },
      buildings: { woodcuttersHut: { woodCost: 0, workSeconds: 5, jobPlaces: 2 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    const [hut] = hutsOf(state);

    let deliveries = 0;
    for (let step = 0; step < 6000; step++) {
      const carriedBefore = state.villagers.map((villager) => villager.carrying);
      const campBefore = camp.resources.wood;
      const treesBefore = state.trees.length;
      const woodBefore = woodOf(state);
      world.advance();

      let delivered = 0;
      state.villagers.forEach((villager, index) => {
        if (villager.job !== null || villager.carrying === carriedBefore[index]) return;
        expect(villager.activity).toBe('haul');
        expect(distanceTo(villager.carrying ? hut : camp, villager)).toBeLessThan(4);
        if (!villager.carrying) delivered += 1;
      });
      expect(camp.resources.wood).toBe(campBefore + delivered);
      expect(hut.resources.wood).toBeGreaterThanOrEqual(0);
      expect(woodOf(state)).toBe(woodBefore + treesBefore - state.trees.length);
      deliveries += delivered;
    }
    expect(deliveries).toBeGreaterThan(5);
  });
});

describe('a People short of Wood', () => {
  it.each([1, 3, 4])("builds a hut in its Foraging Zone, works there, and has more Wood Day after Day (seed %i)", (seed) => {
    // Food enough, so that no gatherer's hut takes some of the Wood.
    const world = createWorld(seed, { camp: { startingWood: 10, startingBerries: 400 } });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);

    const woodAtTheEndOfDay: number[] = [];
    for (let day = 1; day <= 5; day++) {
      advance(world, 2400);
      woodAtTheEndOfDay.push(camp.resources.wood);
    }

    expect(finishedHutsOf(state).length).toBeGreaterThanOrEqual(1);
    expect(workersOf(state, finishedHutsOf(state)[0]).length).toBe(2);
    // The Wood goes up over the Days that follow the first hut, more than enough to pay for it.
    expect(woodAtTheEndOfDay[4]).toBeGreaterThan(woodAtTheEndOfDay[1]);
    expect(woodAtTheEndOfDay[4]).toBeGreaterThan(10);
  });
});

describe("the first woodcutter's hut", () => {
  it('is built without Wood when the Homes have used all of it up, and the People has Wood again', () => {
    // 20 Villagers want five Homes: the 30 Wood of the Camp are gone after three.
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 30 },
      villagers: { startingCount: 20 },
      buildings: { home: { workSeconds: 20 } },
    });
    const { state } = world;
    paint(world, 'housing', 25, 0, 25);
    const homes = () => state.buildings.filter((building) => building.type === 'home');
    advanceUntil(world, 6000, () => homes().filter((home) => home.progress === 1).length === 3);
    advance(world, 1000);
    expect(woodOf(state)).toBe(0);

    paint(world, 'foraging', 60, 0, -30);
    advanceUntil(world, 100, () => hutsOf(state).length > 0);
    const startedAt = state.step;
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);

    expect(finishedHutsOf(state)[0].woodCost).toBe(0);
    // It still takes the building time: 60 s of work, at most three builders at once.
    expect(state.step - startedAt).toBeGreaterThanOrEqual(200);
    advanceUntil(world, 20_000, () => homes().length === 5 && homes().every((home) => home.progress === 1));
  });

  it.each([2, 3, 5, 6, 11, 15])('is finished with the Wood it got so far when the Camp runs dry, and no Wood is wasted on it (seed %i)', (seed) => {
    // 40 Villagers want ten Homes, so all the Wood is spoken for from the start.
    const world = createWorld(seed, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 30, startingBerries: 400 },
      villagers: { startingCount: 40 },
      buildings: { home: { workSeconds: 1e6 }, woodcuttersHut: { gatherSeconds: 1e6 } },
      construction: { secondsBetweenStarts: 0.1 },
    });
    const { state } = world;
    const camp = campOf(state);
    const inHand = () => state.villagers.filter((villager) => villager.carrying === 'wood').length;
    paint(world, 'housing', 25, 0, 25);
    // Too little is left for the hut, but with what is in the hands of the carriers it looks like enough.
    advanceUntil(world, 1000, () => camp.resources.wood < 8);
    expect(camp.resources.wood).toBeGreaterThan(0);
    expect(inHand()).toBeGreaterThan(3);
    paint(world, 'foraging', 60, 0, -30);
    advanceUntil(world, 3, () => hutsOf(state).length > 0);
    const [hut] = hutsOf(state);
    expect(hut.woodCost).toBe(8);

    let given = 0;
    advanceUntil(world, 6000, () => {
      expect(hut.resources.wood).toBeLessThanOrEqual(hut.woodCost);
      if (hut.progress < 1) given = hut.resources.wood;
      return hut.progress === 1;
    });
    expect(given).toBeGreaterThan(0);
    expect(given).toBeLessThan(8);
    expect(hut.woodCost).toBe(given);
    // Every other unit is where it is of use: at the sites of the Homes.
    advance(world, 2000);
    expect(woodOf(state)).toBe(30 - given);
    expect(hut.resources.wood).toBe(0);
    expect(camp.resources.wood + inHand()).toBe(0);
  });

  it('is the only free one: the next hut waits for its Wood', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 0, startingBerries: 400 },
      buildings: { woodcuttersHut: { workSeconds: 5, gatherSeconds: 200, jobPlaces: 1, workerShare: 0.5 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => hutsOf(state).length === 2);
    const [first, second] = hutsOf(state);
    expect(first.woodCost).toBe(0);
    expect(first.progress).toBe(1);

    let brought = 0;
    advanceUntil(world, 40_000, () => {
      expect(hutsOf(state).length).toBe(2);
      expect(second.woodCost).toBe(8);
      if (second.progress < 1 && second.resources.wood < 8) expect(second.progress).toBe(0);
      brought = Math.max(brought, second.resources.wood);
      return second.progress === 1;
    });
    expect(brought).toBe(8);
  });

  it('costs its Wood when the Camp has enough', () => {
    const world = createWorld(5, { map: smallMap, clock: noNight, needs: noNeeds, camp: { startingWood: 8, startingBerries: 400 } });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 6000, () => finishedHutsOf(state).length > 0);
    expect(hutsOf(state)[0].woodCost).toBe(8);
    expect(woodOf(state)).toBe(0);
  });

  it('needs trees even when it is free, and comes as soon as the Player zones some, however late', () => {
    // Real Days: a starving Villager is too slow to get anything done in a short one.
    const world = createWorld(5, { map: smallMap, camp: { startingWood: 0, startingBerries: 0 }, buildings: { home: { woodCost: 4 } } });
    const { state } = world;
    paint(world, 'housing', 20, 25, 0);
    // Away from the wood: no hut there has a single tree to fell.
    const { x, y } = campOf(state);
    expect(treesAround(state, { x: x - 22, y: y + 12 }, 35)).toBe(0);
    paint(world, 'foraging', 5, -22, 12);
    advance(world, 2400 * 5);
    expect(hutsOf(state)).toEqual([]);
    expect(state.villagers.every((villager) => villager.starving)).toBe(true);

    paint(world, 'foraging', 60, 0, -45);
    advanceUntil(world, 2400 * 2, () => finishedHutsOf(state).length > 0);
    advanceUntil(world, 2400 * 25, () =>
      state.villagers.every((villager) => villager.home !== null && !villager.starving),
    );
  });
});

describe("the Building Site of a woodcutter's hut", () => {
  it('gets its Wood before the Homes while the People is short of Wood, even when they were started first', () => {
    // 30 Villagers without a Home: the Homes they start want far more than the 24 Wood of the Camp.
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 24 },
      villagers: { startingCount: 30 },
      buildings: { home: { woodCost: 10, workSeconds: 20 }, woodcuttersHut: { woodCost: 8, workSeconds: 20 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'housing', 25, 0, 25);
    // Long enough for every unit to be spoken for, too short for all of them to have left.
    advanceUntil(world, 200, () => camp.resources.wood <= 12);
    const homesAtFirst = state.buildings.filter((building) => building.type === 'home');
    expect(homesAtFirst.length).toBeGreaterThan(2);
    paint(world, 'foraging', 60);

    // All that is left was claimed for the Homes, but 8 units go to the hut instead.
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);

    // With woodcutters at work, the Homes get theirs in the end.
    expect(homesAtFirst.some((home) => home.progress < 1)).toBe(true);
    advanceUntil(world, 20_000, () => homesAtFirst.every((home) => home.progress === 1));
  });
});

describe('felled trees', () => {
  it('grow back after the time in the settings, in the same place', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      shortages: { woodWanted: 100 },
      buildings: { woodcuttersHut: { woodCost: 0, workSeconds: 5 } },
      plants: { treeRegrowSeconds: 90 },
    });
    const { state } = world;
    const treesAtFirst = new Map(state.trees.map((tree) => [tree.id, { ...tree }]));
    paint(world, 'foraging', 60);

    /** The step at which each missing tree was felled, by tree id. */
    const felledAt = new Map<number, number>();
    let grownBack = 0;
    for (let step = 0; step < 6000; step++) {
      const before = state.trees;
      world.advance();
      // The list is only another one when the trees have changed.
      if (state.trees === before) continue;
      const standing = new Set(state.trees.map((tree) => tree.id));
      const stoodBefore = new Set(before.map((tree) => tree.id));
      for (const id of stoodBefore) if (!standing.has(id)) felledAt.set(id, state.step);
      for (const tree of state.trees) {
        if (stoodBefore.has(tree.id)) continue;
        expect(state.step - felledAt.get(tree.id)!).toBe(900);
        expect(tree).toEqual(treesAtFirst.get(tree.id));
        felledAt.delete(tree.id);
        grownBack += 1;
      }
      expect(state.trees.length + felledAt.size).toBe(treesAtFirst.size);
      for (const step of felledAt.values()) expect(state.step - step).toBeLessThan(900);
    }
    expect(grownBack).toBeGreaterThan(5);
  });

  it('never grow back inside a Building that has risen in their place', () => {
    // Every tree near the Camp falls, and Homes rise all over the clearing before the trees are back.
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 0 },
      villagers: { startingCount: 40, walkSpeed: 6 },
      shortages: { woodWanted: 10_000 },
      buildings: {
        home: { woodCost: 0, workSeconds: 5, room: 1 },
        woodcuttersHut: { woodCost: 0, workSeconds: 5, workRadius: 40, gatherSeconds: 1 },
      },
      plants: { treeRegrowSeconds: 300 },
    });
    const { state } = world;
    const treesAtFirst = [...state.trees];
    paint(world, 'foraging', 70);
    advance(world, 1500);
    const [hut] = hutsOf(state);
    world.submit({ kind: 'paintZone', x: hut.x, y: hut.y, radius: 40, zoneType: 'housing' });

    advance(world, 1000);
    const isUnderBuilding = (tree: { x: number; y: number }) =>
      state.buildings.some((building) => distanceTo(building, tree) === 0);
    const builtOver = treesAtFirst.filter(isUnderBuilding);
    expect(builtOver.length).toBeGreaterThan(3);

    let grownBack = 0;
    for (let step = 0; step < 6000; step++) {
      const before = state.trees;
      world.advance();
      if (state.trees === before) continue;
      grownBack += state.trees.filter((tree) => !before.includes(tree)).length;
      expect(state.trees.some(isUnderBuilding)).toBe(false);
    }
    expect(grownBack).toBeGreaterThan(20);
  });
});

describe('Villagers with a Job', () => {
  it('still eat, rest, and go Home at night, and are back at work in the morning', () => {
    const needs = { hungryAt: 0.5, tiredAt: 0.7 };
    const world = createWorld(5, {
      map: smallMap,
      clock: { dayLengthSeconds: 240, nightLengthSeconds: 80 },
      camp: { startingWood: 30, startingBerries: 400 },
      shortages: { woodWanted: 100 },
      needs: { ...needs, hungerPerSecond: 1 / 200, hungerPerBerry: 0.5, tirednessPerSecond: 1 / 300 },
      buildings: { home: { woodCost: 2, workSeconds: 10 }, woodcuttersHut: { woodCost: 2, workSeconds: 10 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);
    paint(world, 'housing', 20, 0, -15);
    advance(world, 2400);
    const workers = state.villagers.filter((villager) => villager.job !== null);
    expect(workers.length).toBeGreaterThanOrEqual(2);

    const stepsSpent = { eat: 0, restByDay: 0 };
    for (let day = 2; day <= 4; day++) {
      const worked = new Set<number>();
      for (let step = 0; step < 2400; step++) {
        const before = workers.map(({ hunger, tiredness }) => ({ hunger, tiredness }));
        const wasNight = state.clock.isNight;
        world.advance();
        workers.forEach((worker, index) => {
          if (worker.activity === 'work') {
            expect(state.clock.isNight).toBe(false);
            expect(before[index].hunger).toBeLessThan(needs.hungryAt);
            expect(before[index].tiredness).toBeLessThan(needs.tiredAt);
            if (state.clock.timeOfDay < 0.25) worked.add(worker.id);
          }
          if (worker.activity === 'eat') stepsSpent.eat += 1;
          if (worker.activity === 'rest' && !state.clock.isNight) stepsSpent.restByDay += 1;
          // Whoever has a Job neither builds nor carries for others.
          expect(['work', 'eat', 'rest', 'idle']).toContain(worker.activity);
        });
        // At the end of the night, each one is at its Home, or at the Camp without one.
        if (wasNight && !state.clock.isNight) {
          for (const worker of workers) {
            const home = state.buildings.find((building) => building.id === worker.home) ?? camp;
            expect(distanceTo(home, worker)).toBeLessThan(5);
          }
        }
      }
      // Everyone was at work again early in the Day.
      expect(worked.size).toBe(workers.length);
    }
    expect(stepsSpent.eat).toBeGreaterThan(0);
    expect(stepsSpent.restByDay).toBeGreaterThan(0);
  });

  it('get tired faster than idle ones, and so do those who carry and build', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      shortages: { woodWanted: 100 },
      needs: { startingLevelMax: 0, hungerPerSecond: 0, tirednessPerSecond: 0.001, workingTirednessFactor: 2, tiredAt: 0.9 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);

    const seen = new Set<string>();
    for (let step = 0; step < 4000; step++) {
      const before = state.villagers.map((villager) => villager.tiredness);
      world.advance();
      state.villagers.forEach((villager, index) => {
        const rise = villager.tiredness - before[index];
        if (rise <= 0) return;
        // Per step of 0.1 s.
        expect(rise).toBeCloseTo(villager.activity === 'idle' ? 0.0001 : 0.0002, 9);
        seen.add(villager.activity);
      });
    }
    expect([...seen].sort()).toEqual(['build', 'haul', 'idle', 'work']);
  });

  it('take twice as long to fell a tree when starving, at half the pace', () => {
    /** Steps that a woodcutter stands beside the tree it fells. */
    const stepsPerTree = (hungerPerSecond: number) => {
      const world = createWorld(5, {
        map: smallMap,
        clock: noNight,
        camp: { startingBerries: 0 },
        needs: { startingLevelMax: 0, hungerPerSecond, tirednessPerSecond: 0, starvingSpeedFactor: 0.5 },
        shortages: { woodWanted: 100 },
        buildings: { woodcuttersHut: { woodCost: 0, workSeconds: 5, jobPlaces: 1, gatherSeconds: 10, workerShare: 0.1 } },
      });
      const { state } = world;
      paint(world, 'foraging', 60);
      advanceUntil(world, 3000, () => state.villagers.some((villager) => villager.job !== null));
      const woodcutter = state.villagers.find((villager) => villager.job !== null)!;
      let stoodStill = 0;
      const trees = state.trees.length;
      for (let step = 0; step < 6000 && state.trees.length === trees; step++) {
        const { x, y } = woodcutter;
        world.advance();
        stoodStill = woodcutter.activity === 'work' && woodcutter.x === x && woodcutter.y === y ? stoodStill + 1 : 0;
      }
      return stoodStill;
    };

    expect(stepsPerTree(0) / 100).toBeCloseTo(1, 1);
    expect(stepsPerTree(1) / 200).toBeCloseTo(1, 1);
  });
});

/** Every cell that can be walked to from a position without going further than `radius` metres from `centre`. */
function cellsWithinWalk(state: WorldState, from: { x: number; y: number }, centre: Building, radius: number): Set<number> {
  const { size } = state.terrain;
  const start = Math.floor(from.y) * size + Math.floor(from.x);
  const reached = new Set([start]);
  const frontier = [start];
  while (frontier.length > 0) {
    const cell = frontier.pop()!;
    const cx = cell % size;
    const cy = Math.floor(cell / size);
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      const next = ny * size + nx;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || state.walkBlocked[next] || reached.has(next)) continue;
      if (metresBetween(centre, { x: nx + 0.5, y: ny + 0.5 }) > radius) continue;
      reached.add(next);
      frontier.push(next);
    }
  }
  return reached;
}

describe('trees that stand behind the water', () => {
  it.each([40, 102, 215])('are left alone, and the woodcutters go on with the others (seed %i)', (seed) => {
    const workRadius = 60;
    const world = createWorld(seed, {
      // More water than usual, woods all over what land there is, and a hut that may stand far from the Camp.
      map: { ...smallMap, meanHeight: 1.5, hillHeight: 14, hillWidth: 110, woodsPerSquareKm: 90 },
      clock: noNight,
      needs: noNeeds,
      shortages: { woodWanted: 100 },
      buildings: { woodcuttersHut: { woodCost: 0, workSeconds: 5, workRadius, gatherSeconds: 1, site: { nearCamp: 0 } } },
    });
    const { state } = world;
    paint(world, 'foraging', 120);
    advanceUntil(world, 3000, () => finishedHutsOf(state).length > 0);
    const [hut] = hutsOf(state);
    const [woodcutter] = workersOf(state, hut);
    // A little more than the work radius, for the cells at its edge.
    const reached = cellsWithinWalk(state, woodcutter, hut, workRadius + 2);
    const behindTheWater = state.trees.filter(
      (tree) =>
        metresBetween(hut, tree) < workRadius && !reached.has(Math.floor(tree.y) * state.terrain.size + Math.floor(tree.x)),
    );
    expect(behindTheWater.length).toBeGreaterThan(0);

    const treesAtFirst = state.trees;
    advance(world, 9000);

    const felled = treesAtFirst.filter((tree) => !state.trees.includes(tree));
    expect(felled.length).toBeGreaterThan(10);
    for (const tree of behindTheWater) expect(state.trees).toContain(tree);
  });
});

describe('a People with woodcutters', () => {
  it('does exactly the same for the same seed and the same Interventions at the same steps', () => {
    const run = () => {
      const world = createWorld(5, {
        map: smallMap,
        clock: { dayLengthSeconds: 60, nightLengthSeconds: 20 },
        plants: { treeRegrowSeconds: 60 },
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
    expect(second.trees).toEqual(first.trees);
  });
});
