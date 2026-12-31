import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { World, WorldState } from '../src/simulation';
import { advance, advanceUntil, campOf, noNeeds, noNight, paint, smallMap } from './helpers';

// With seed 5 there are a wood and some berry bushes close to the Camp of the small map.

type Work = 'laborer' | 'woodcutter' | 'gatherer';

function workOf(state: WorldState, job: number | null): Work {
  if (job === null) return 'laborer';
  return state.buildings[job].type === 'woodcuttersHut' ? 'woodcutter' : 'gatherer';
}

function count(state: WorldState, work: Work): number {
  return state.villagers.filter(({ job }) => workOf(state, job) === work).length;
}

/** Units of a Resource in the huts. */
function waitingInHuts(state: WorldState): number {
  return state.buildings
    .filter((building) => building.jobPlaces > 0 && building.progress === 1)
    .reduce((sum, { resources }) => sum + resources.wood + resources.berries, 0);
}

/** One Villager that goes from one work to another. */
interface Change {
  readonly villager: number;
  readonly step: number;
  readonly from: Work;
  readonly to: Work;
  /** Whether it had something in its hands at that moment. */
  readonly isLaden: boolean;
}

/** Advances the world, and tells every change of work there was. `afterStep` is called after each step. */
function changesOver(world: World, steps: number, afterStep: () => void = () => {}): Change[] {
  const { state } = world;
  const jobs = state.villagers.map(({ job }) => job);
  const changes: Change[] = [];
  for (let step = 0; step < steps; step++) {
    world.advance();
    state.villagers.forEach(({ id, job, carrying }, index) => {
      if (job === jobs[index]) return;
      const from = workOf(state, jobs[index]);
      changes.push({ villager: id, step: state.step, from, to: workOf(state, job), isLaden: carrying !== null });
      jobs[index] = job;
    });
    afterStep();
  }
  return changes;
}

function countChanges(changes: readonly Change[], from: Work, to: Work): number {
  return changes.filter((change) => change.from === from && change.to === to).length;
}

describe('Villagers change work', () => {
  it('from food to Wood when there is food enough and Building Sites use up the Wood', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      // Nobody eats: once there is food enough, there always is.
      needs: noNeeds,
      camp: { startingWood: 40, startingBerries: 0 },
      buildings: { home: { woodCost: 30 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);
    advanceUntil(world, 2400 * 8, () => camp.resources.berries >= 30);
    advance(world, 2400);
    expect(count(state, 'gatherer')).toBeGreaterThan(1);
    expect(count(state, 'woodcutter')).toBe(0);

    paint(world, 'housing', 20, 25, 0);
    const changes = changesOver(world, 2400 * 3);
    expect(count(state, 'woodcutter')).toBeGreaterThan(1);
    expect(countChanges(changes, 'gatherer', 'woodcutter')).toBeGreaterThan(0);
    expect(countChanges(changes, 'woodcutter', 'gatherer')).toBe(0);
    expect(countChanges(changes, 'laborer', 'gatherer')).toBe(0);
  });

  it('from Wood to food when there is Wood enough and the Berries get eaten', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: { hungerPerSecond: 1 / 480 },
      camp: { startingWood: 0, startingBerries: 70 },
    });
    const { state } = world;
    const { resources } = campOf(state);
    paint(world, 'foraging', 60);
    advanceUntil(world, 2400 * 8, () => resources.berries < 30);
    expect(count(state, 'woodcutter')).toBeGreaterThan(1);
    expect(count(state, 'gatherer')).toBe(0);

    const changes = changesOver(world, 2400 * 3);
    expect(countChanges(changes, 'woodcutter', 'gatherer')).toBeGreaterThan(0);
    expect(count(state, 'gatherer')).toBeGreaterThan(count(state, 'woodcutter'));
  });

  it('from the huts to carrying when more is gathered than the Laborers can carry away', () => {
    const quick = { woodCost: 0, workSeconds: 5, jobPlaces: 9, gatherSeconds: 1 };
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 0, startingBerries: 400 },
      buildings: { woodcuttersHut: quick },
      shortages: { woodWanted: 40 },
      construction: { daysBetweenHuts: 100 },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => count(state, 'woodcutter') > 0);
    advance(world, 1);
    expect(count(state, 'laborer')).toBeLessThanOrEqual(2);

    let mostWaiting = 0;
    const changes = changesOver(world, 2400 * 3, () => {
      mostWaiting = Math.max(mostWaiting, waitingInHuts(state));
    });
    expect(mostWaiting).toBeGreaterThan(20);
    expect(countChanges(changes, 'woodcutter', 'laborer')).toBeGreaterThan(2);
    expect(waitingInHuts(state)).toBeLessThan(mostWaiting / 2);
    expect(camp.resources.wood).toBeGreaterThan(40);
  });
});

describe('hauling and building', () => {
  it('take workers out of the huts when many Building Sites wait for their Wood', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 200, startingBerries: 0 },
      shortages: { berriesWantedPerVillager: 1000 },
      // Picking takes so long that hardly anything ever waits in the hut.
      buildings: { gatherersHut: { woodCost: 0, workSeconds: 5, jobPlaces: 8, gatherSeconds: 200 }, home: { woodCost: 30 } },
      construction: { daysBetweenHuts: 100 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => count(state, 'gatherer') === 8);
    // For as long as nothing waits, they stay.
    expect(changesOver(world, 2400 * 2)).toEqual([]);

    paint(world, 'housing', 25, 25, 0);
    const changes = changesOver(world, 1200);
    expect(countChanges(changes, 'gatherer', 'laborer')).toBeGreaterThan(3);
    // Food is as short as before, but the last gatherer stays.
    expect(count(state, 'gatherer')).toBeGreaterThan(0);
  });

  it.each([2, 3, 5])('go on while everything is short and there are places for all in the huts (seed %i)', (seed) => {
    const huts = { woodCost: 0, workSeconds: 5, jobPlaces: 10 };
    const world = createWorld(seed, {
      map: smallMap,
      clock: noNight,
      camp: { startingWood: 0, startingBerries: 10 },
      shortages: { woodWanted: 10_000, berriesWantedPerVillager: 1000 },
      buildings: { woodcuttersHut: huts, gatherersHut: huts },
    });
    const { state } = world;
    const camp = campOf(state);
    paint(world, 'foraging', 70);
    paint(world, 'housing', 20, 25, 0);
    let steps = 0;
    let deliveries = 0;
    let atCamp = camp.resources.wood + camp.resources.berries;
    /** Steps since something last arrived at the Camp or at a Building Site, or was built. */
    let longestBreak = 0;
    let lastSign = 0;
    changesOver(world, 2400 * 8, () => {
      steps += 1;
      expect(count(state, 'laborer')).toBeGreaterThan(0);
      const now = camp.resources.wood + camp.resources.berries;
      if (now > atCamp) deliveries += 1;
      if (now > atCamp || state.villagers.some(({ isBuilding, activity }) => isBuilding || activity === 'haul')) lastSign = steps;
      if (waitingInHuts(state) === 0) lastSign = steps;
      longestBreak = Math.max(longestBreak, steps - lastSign);
      atCamp = now;
    });
    expect(deliveries).toBeGreaterThan(20);
    // Half a Day at most, when the few Laborers all rest or eat.
    expect(longestBreak).toBeLessThan(1200);
    expect(state.villagers.every((villager) => villager.home !== null)).toBe(true);
  });
});

describe('a Villager that has changed work', () => {
  /** The shortest time between two changes of the same Villager, in steps, and how many times one changed again. */
  const shortestStay = (seed: number, daysInSameWork: number) => {
    const world = createWorld(seed, {
      map: smallMap,
      // Short Days, so that there are many of them, and little hunger or tiredness for as long as that takes.
      clock: { dayLengthSeconds: 60, nightLengthSeconds: 10 },
      camp: { startingWood: 0, startingBerries: 10 },
      jobs: { daysInSameWork, worthChanging: 0.1 },
    });
    paint(world, 'foraging', 60);
    paint(world, 'housing', 20, 25, 0);
    const last = new Map<number, Change>();
    const stays: { steps: number; work: Work }[] = [];
    for (const change of changesOver(world, 600 * 60)) {
      const before = last.get(change.villager);
      if (before) stays.push({ steps: change.step - before.step, work: change.from });
      last.set(change.villager, change);
    }
    return stays;
  };

  it.each([3, 5, 8])('stays with the new one for at least a Day, also as a Laborer (seed %i)', (seed) => {
    const stays = shortestStay(seed, 1);
    expect(Math.min(...stays.map(({ steps }) => steps))).toBeGreaterThanOrEqual(600);
    // Both kinds of work were left again, some of them soon: it is the rule that keeps the others.
    for (const isLaborer of [true, false]) {
      const steps = stays.filter(({ work }) => (work === 'laborer') === isLaborer).map((stay) => stay.steps);
      expect(Math.min(...steps)).toBeLessThan(900);
    }
  });

  it('stays for as long as the settings say', () => {
    expect(Math.min(...shortestStay(5, 3).map(({ steps }) => steps))).toBeGreaterThanOrEqual(1800);
    expect(Math.min(...shortestStay(5, 0.5).map(({ steps }) => steps))).toBeLessThan(600);
  });
});

describe('the start of the game', () => {
  it('leaves everybody free to take a Job at once, before a Day is over', () => {
    const world = createWorld(5, {
      map: smallMap,
      camp: { startingWood: 0, startingBerries: 400 },
      buildings: { woodcuttersHut: { workSeconds: 5 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 1000, () => state.buildings.some(({ type, progress }) => type === 'woodcuttersHut' && progress === 1));
    expect(count(state, 'woodcutter')).toBe(2);
  });
});

describe('a Villager with something in its hands', () => {
  it('delivers it when it changes work, and no Resource is lost', () => {
    const huts = { woodCost: 0, workSeconds: 5, gatherSeconds: 3, jobPlaces: 4 };
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 0, startingBerries: 0 },
      shortages: { woodWanted: 60, berriesWantedPerVillager: 6 },
      buildings: { woodcuttersHut: huts, gatherersHut: huts },
      jobs: { daysInSameWork: 0.05, worthChanging: 0.02 },
      plants: { bushRefillSeconds: 1e6, treeRegrowSeconds: 1e6 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    /** Every unit there is: in the Buildings, in the hands, and still on the plants. Nothing is eaten or built. */
    const totals = () => {
      const held = (resource: 'wood' | 'berries') =>
        state.buildings.reduce((sum, { resources }) => sum + resources[resource], 0) +
        state.villagers.filter(({ carrying }) => carrying === resource).length;
      return {
        wood: held('wood') + state.trees.length,
        berries: held('berries') + state.berryBushes.reduce((sum, bush) => sum + bush.berries, 0),
      };
    };
    const atFirst = totals();
    const changes = changesOver(world, 2400 * 5, () => {
      expect(totals()).toEqual(atFirst);
      // Whoever holds something is doing something about it, with nobody hungry or tired.
      for (const { carrying, activity } of state.villagers) if (carrying) expect(['work', 'haul']).toContain(activity);
    });
    expect(changes.filter(({ isLaden, from }) => isLaden && from === 'laborer').length).toBeGreaterThan(0);
    expect(changes.filter(({ isLaden, from }) => isLaden && from !== 'laborer').length).toBeGreaterThan(2);
  });
});

describe('a village that has settled', () => {
  it.each([1, 7, 15])('does not swing: on most Days nobody changes work (seed %i)', (seed) => {
    const world = createWorld(seed);
    paint(world, 'foraging', 90);
    paint(world, 'housing', 22, 25, 0);
    advance(world, 2400 * 10);

    let quietDays = 0;
    for (let day = 11; day <= 20; day++) {
      const changes = changesOver(world, 2400);
      expect(new Set(changes.map(({ villager }) => villager)).size).toBeLessThan(5);
      if (changes.length === 0) quietDays += 1;
    }
    expect(quietDays).toBeGreaterThan(5);
  });
});

describe('a People of a few Villagers', () => {
  it.each([1, 2, 4])("has a woodcutter's hut with somebody at work in it, and its Wood reaches the Camp (%i Villagers)", (startingCount) => {
    const world = createWorld(5, {
      map: smallMap,
      villagers: { startingCount },
      camp: { startingWood: 10, startingBerries: 400 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 2400 * 2, () => count(state, 'woodcutter') > 0);
    const woodAtFirst = campOf(state).resources.wood;
    advance(world, 2400 * 4);
    expect(campOf(state).resources.wood).toBeGreaterThan(woodAtFirst);
  });
});

describe('a hut whose places nobody may take yet', () => {
  it('waits for its workers, and no other hut of its type is started', () => {
    const quick = { woodCost: 0, workSeconds: 5 };
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 40, startingBerries: 0 },
      // The first hut takes all but one of the Villagers, and nobody may change for as long as this runs.
      jobs: { daysInSameWork: 100 },
      buildings: { woodcuttersHut: quick, gatherersHut: { ...quick, jobPlaces: 9 }, home: { woodCost: 100 } },
      construction: { daysBetweenHuts: 0 },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 2400 * 15, () => campOf(state).resources.berries >= 30);
    expect(count(state, 'gatherer')).toBe(9);

    // The Home leaves the People short of Wood, and there is food enough by now.
    paint(world, 'housing', 20, 25, 0);
    const woodcuttersHuts = () => state.buildings.filter(({ type }) => type === 'woodcuttersHut');
    advanceUntil(world, 2400, () => woodcuttersHuts().some(({ progress }) => progress === 1));
    advance(world, 2400 * 3);
    expect(count(state, 'woodcutter')).toBe(0);
    expect(woodcuttersHuts().length).toBe(1);
  });
});
