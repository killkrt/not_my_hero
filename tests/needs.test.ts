import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { Building, World, WorldState } from '../src/simulation';

/** A small map, and no night unless a test asks for one: 0.1 s per step. */
const smallMap = { size: 256 } as const;
const noNight = { dayLengthSeconds: 240, nightLengthSeconds: 0 } as const;

function campOf(state: WorldState): Building {
  const camp = state.buildings.find((building) => building.type === 'camp');
  if (!camp) throw new Error('this world has no Camp');
  return camp;
}

function advance(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) world.advance();
}

/** Metres from a Villager to the centre of the Camp. The Camp is 8 m by 6 m, so within 8 m is right beside it. */
function distanceToCamp(state: WorldState, villager: { x: number; y: number }): number {
  const camp = campOf(state);
  return Math.hypot(villager.x - camp.x, villager.y - camp.y);
}

describe('hunger', () => {
  it('rises steadily, at the rate in the settings', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      needs: { startingLevelMax: 0, hungerPerSecond: 0.01, hungryAt: 0.9 },
    });
    expect(world.state.villagers.map((villager) => villager.hunger)).toEqual(Array(10).fill(0));

    advance(world, 100);
    for (const villager of world.state.villagers) expect(villager.hunger).toBeCloseTo(0.1);

    advance(world, 300);
    for (const villager of world.state.villagers) expect(villager.hunger).toBeCloseTo(0.4);
  });

  it('sends a hungry Villager to the Camp to eat one unit of Berries, and falls', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 1, strollRadius: 40 },
      camp: { startingBerries: 5 },
      needs: { startingLevelMax: 0, hungerPerSecond: 0.01, hungryAt: 0.5, hungerPerBerry: 0.4 },
    });
    const { state } = world;
    const [villager] = state.villagers;

    // Hungry after 50 s. Until then it has no reason to eat.
    advance(world, 495);
    expect(villager.activity).toBe('idle');
    expect(campOf(state).resources.berries).toBe(5);

    advance(world, 10);
    expect(villager.activity).toBe('eat');

    let hungerBefore = villager.hunger;
    for (let step = 0; step < 600 && campOf(state).resources.berries === 5; step++) {
      hungerBefore = villager.hunger;
      world.advance();
    }
    expect(campOf(state).resources).toEqual({ wood: 40, berries: 4 });
    expect(distanceToCamp(state, villager)).toBeLessThan(8);
    expect(hungerBefore - villager.hunger).toBeCloseTo(0.4, 2);

    // Fed: it goes back to what it was doing, and leaves the other Berries alone.
    advance(world, 10);
    expect(villager.activity).toBe('idle');
    expect(campOf(state).resources.berries).toBe(4);
  });
});

describe('starving', () => {
  /** The furthest any one of the Villagers walks in a single step over `steps` steps. */
  function longestStepOver(world: World, steps: number): number {
    let longest = 0;
    for (let step = 0; step < steps; step++) {
      const before = world.state.villagers.map(({ x, y }) => ({ x, y }));
      world.advance();
      world.state.villagers.forEach((villager, index) => {
        longest = Math.max(longest, Math.hypot(villager.x - before[index].x, villager.y - before[index].y));
      });
    }
    return longest;
  }

  it('comes with no Berries at the Camp: Villagers slow down but keep going, and none dies', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { walkSpeed: 2 },
      camp: { startingBerries: 0 },
      needs: { startingLevelMax: 0, hungerPerSecond: 0.02, hungryAt: 0.5, starvingSpeedFactor: 0.25 },
      // On a Trail they would walk faster: see trails.test.ts.
      trails: { speedFactor: 1 },
    });
    const { state } = world;

    // Hunger is at its highest after 50 s. Up to then, hungry or not, they walk at 2 m/s: 0.2 m per step.
    expect(longestStepOver(world, 490)).toBeCloseTo(0.2);
    expect(state.villagers.every((villager) => !villager.starving)).toBe(true);

    advance(world, 20);
    expect(state.villagers.every((villager) => villager.starving && villager.hunger === 1)).toBe(true);

    // An hour of game time later they are all still there, and still strolling, at a quarter of the speed.
    for (let minutes = 0; minutes < 60; minutes += 10) {
      expect(longestStepOver(world, 6000)).toBeCloseTo(0.05);
      expect(state.villagers.length).toBe(10);
      expect(state.villagers.every((villager) => villager.starving && villager.activity !== 'eat')).toBe(true);
    }
    expect(campOf(state).resources.berries).toBe(0);
  });

  it('ends when the Villager eats', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 1, walkSpeed: 2, strollRadius: 40 },
      camp: { startingBerries: 1 },
      // It only thinks of eating once it is starving.
      needs: { startingLevelMax: 0, hungerPerSecond: 0.01, hungryAt: 1, hungerPerBerry: 0.9, starvingSpeedFactor: 0.25 },
    });
    const { state } = world;
    const [villager] = state.villagers;
    for (let step = 0; step < 1100 && !villager.starving; step++) world.advance();
    expect(villager.starving).toBe(true);

    for (let step = 0; step < 1200 && campOf(state).resources.berries > 0; step++) {
      expect(villager.starving).toBe(true);
      world.advance();
    }

    expect(campOf(state).resources.berries).toBe(0);
    expect(villager.starving).toBe(false);
    expect(villager.hunger).toBeLessThan(0.2);
    expect(longestStepOver(world, 300)).toBeCloseTo(0.2);
  });
});

describe('tiredness', () => {
  it('rises while awake, sends a tired Villager to the Camp to rest, and falls there until it is rested', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 1, strollRadius: 40 },
      needs: {
        startingLevelMax: 0,
        hungerPerSecond: 0,
        tirednessPerSecond: 0.01,
        tiredAt: 0.5,
        restedAt: 0.1,
        restAtCampPerSecond: 0.02,
      },
    });
    const { state } = world;
    const [villager] = state.villagers;
    expect(villager.tiredness).toBe(0);

    advance(world, 495);
    expect(villager.tiredness).toBeCloseTo(0.495);
    expect(villager.activity).toBe('idle');

    advance(world, 10);
    expect(villager.activity).toBe('rest');

    // It keeps getting more tired on the way, and recovers only once it is at the Camp.
    for (let step = 0; step < 600 && villager.tiredness >= 0.5; step++) world.advance();
    expect(distanceToCamp(state, villager)).toBeLessThan(8);

    // Once at rest it stays put. From 0.5 down to 0.1, at 0.02 per second, takes 20 s.
    const bed = { x: villager.x, y: villager.y };
    advance(world, 100);
    expect(villager.tiredness).toBeCloseTo(0.3, 1);
    advance(world, 90);
    expect(villager.activity).toBe('rest');
    expect({ x: villager.x, y: villager.y }).toEqual(bed);

    advance(world, 20);
    expect(villager.activity).toBe('idle');
    expect(villager.tiredness).toBeGreaterThan(0.05);
    expect(villager.tiredness).toBeLessThan(0.15);
  });

  it('gives way to hunger when hunger is the more urgent of the two, and the other way round', () => {
    const activityWith = (hungerPerSecond: number, tirednessPerSecond: number) => {
      const world = createWorld(1, {
        map: smallMap,
        clock: noNight,
        villagers: { startingCount: 1, walkSpeed: 0.01 },
        needs: { startingLevelMax: 0, hungerPerSecond, hungryAt: 0.5, tirednessPerSecond, tiredAt: 0.5 },
      });
      // Both Needs are above their threshold after 70 s, and it walks too slowly to have done anything about them.
      const { x, y } = world.state.villagers[0];
      expect(distanceToCamp(world.state, { x, y })).toBeGreaterThan(8);
      advance(world, 700);
      return world.state.villagers[0].activity;
    };

    expect(activityWith(0.01, 0.008)).toBe('eat');
    expect(activityWith(0.008, 0.01)).toBe('rest');
  });
});

describe('night', () => {
  it('sends every Villager to the Camp to rest, and in the morning they are active again', () => {
    // Days of 100 s, the last 40 s night: at 0.1 s per step, night falls at step 600 of each Day.
    const world = createWorld(1, {
      map: smallMap,
      clock: { dayLengthSeconds: 100, nightLengthSeconds: 40 },
      villagers: { startingCount: 30, strollRadius: 30, walkSpeed: 4 },
      // They are hungry before the night falls, and still tired when it ends.
      needs: {
        hungerPerSecond: 0.012,
        hungryAt: 0.5,
        tirednessPerSecond: 0.004,
        tiredAt: 0.9,
        restedAt: 0.1,
        restAtCampPerSecond: 0.005,
      },
    });
    const { state } = world;
    const positions = () => state.villagers.map(({ x, y }) => ({ x, y }));

    for (let day = 1; day <= 3; day++) {
      advance(world, 599);
      expect(state.clock.isNight).toBe(false);
      expect(state.villagers.every((villager) => villager.activity !== 'rest')).toBe(true);

      // As night falls they all stop what they are doing.
      advance(world, 1);
      expect(state.clock.isNight).toBe(true);
      expect(state.villagers.every((villager) => villager.activity === 'rest')).toBe(true);

      // Later in the night they are all at the Camp, lying still, and stay so to its end.
      advance(world, 350);
      const beds = positions();
      for (const villager of state.villagers) expect(distanceToCamp(state, villager)).toBeLessThan(8);
      advance(world, 49);
      expect(state.clock.isNight).toBe(true);
      expect(positions()).toEqual(beds);

      advance(world, 1);
      expect(state.clock.day).toBe(day + 1);
      expect(state.villagers.some((villager) => villager.tiredness > 0.1)).toBe(true);
      expect(state.villagers.every((villager) => villager.activity !== 'rest')).toBe(true);
    }
  });
});
