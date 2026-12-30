import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { World } from '../src/simulation';

/** A small map, and short Days: 6 s of game time, the last 2 s night. At 0.1 s per step, a Day is 60 steps. */
const shortDays = {
  map: { size: 64 },
  clock: { dayLengthSeconds: 6, nightLengthSeconds: 2 },
} as const;
const STEPS_PER_SHORT_DAY = 60;

function advance(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) world.advance();
}

describe('the clock', () => {
  it('starts on day 1, at dawn', () => {
    const { clock } = createWorld(7, shortDays).state;

    expect(clock.day).toBe(1);
    expect(clock.timeOfDay).toBe(0);
    expect(clock.isNight).toBe(false);
  });

  it('moves through the Day and starts the next one, with the day length from the settings', () => {
    const world = createWorld(7, shortDays);

    advance(world, STEPS_PER_SHORT_DAY / 2);
    expect(world.state.clock.day).toBe(1);
    expect(world.state.clock.timeOfDay).toBe(0.5);

    advance(world, STEPS_PER_SHORT_DAY / 2 - 1);
    expect(world.state.clock.day).toBe(1);
    expect(world.state.clock.timeOfDay).toBeCloseTo(59 / 60);

    advance(world, 1);
    expect(world.state.clock.day).toBe(2);
    expect(world.state.clock.timeOfDay).toBe(0);

    advance(world, 3 * STEPS_PER_SHORT_DAY + 15);
    expect(world.state.clock.day).toBe(5);
    expect(world.state.clock.timeOfDay).toBe(0.25);
  });

  it('makes the last third of each Day night', () => {
    const world = createWorld(7, shortDays);

    for (let day = 1; day <= 3; day++) {
      const nights: boolean[] = [];
      for (let step = 0; step < STEPS_PER_SHORT_DAY; step++) {
        expect(world.state.clock.day).toBe(day);
        nights.push(world.state.clock.isNight);
        world.advance();
      }
      // 60 steps in a Day: 40 of daylight, then 20 of night.
      expect(nights.indexOf(true)).toBe(40);
      expect(nights.slice(0, 40).every((isNight) => !isNight)).toBe(true);
      expect(nights.slice(40).every((isNight) => isNight)).toBe(true);
    }
  });

  it('by default has Days of 240 s, the last 80 s night', () => {
    // The default step is 0.1 s of game time: 2400 steps in a Day, night from step 1600.
    const world = createWorld(7, { map: { size: 64 } });

    advance(world, 1599);
    expect(world.state.clock.isNight).toBe(false);

    advance(world, 1);
    expect(world.state.clock.isNight).toBe(true);
    expect(world.state.clock.day).toBe(1);

    advance(world, 799);
    expect(world.state.clock.isNight).toBe(true);
    expect(world.state.clock.day).toBe(1);

    advance(world, 1);
    expect(world.state.clock.isNight).toBe(false);
    expect(world.state.clock.day).toBe(2);
  });

  it('tells at what time of day the night begins', () => {
    expect(createWorld(7, shortDays).state.clock.nightStart).toBeCloseTo(2 / 3);

    const halfNight = createWorld(7, { map: { size: 64 }, clock: { dayLengthSeconds: 6, nightLengthSeconds: 3 } });
    expect(halfNight.state.clock.nightStart).toBe(0.5);
    advance(halfNight, 29);
    expect(halfNight.state.clock.isNight).toBe(false);
    advance(halfNight, 1);
    expect(halfNight.state.clock.timeOfDay).toBe(0.5);
    expect(halfNight.state.clock.isNight).toBe(true);
  });

  it('stays current for whoever holds it: the same clock shows the time after every step', () => {
    const world = createWorld(7, shortDays);
    const { clock } = world.state;

    advance(world, STEPS_PER_SHORT_DAY + 45);

    expect(clock.day).toBe(2);
    expect(clock.timeOfDay).toBe(0.75);
    expect(clock.isNight).toBe(true);
  });
});

describe('game speed', () => {
  /** A frame of the Game loop: the speed only decides how many steps it runs. */
  function runFrames(world: World, frames: number, stepsPerFrame: number): void {
    for (let frame = 0; frame < frames; frame++) advance(world, stepsPerFrame);
  }

  it('does not change the outcome: the same number of steps gives the same state at 1x, 2x and 4x', () => {
    const settings = { map: { size: 128 }, clock: shortDays.clock };
    const atNormalSpeed = createWorld(7, settings);
    const atDoubleSpeed = createWorld(7, settings);
    const atFourfoldSpeed = createWorld(7, settings);

    // 200 steps each: three Days and a third.
    runFrames(atNormalSpeed, 200, 1);
    runFrames(atDoubleSpeed, 100, 2);
    runFrames(atFourfoldSpeed, 50, 4);

    expect(atNormalSpeed.state.step).toBe(200);
    expect(atNormalSpeed.state.clock).toEqual({ day: 4, timeOfDay: 20 / 60, isNight: false, nightStart: 40 / 60 });
    expect(atDoubleSpeed.state).toEqual(atNormalSpeed.state);
    expect(atFourfoldSpeed.state).toEqual(atNormalSpeed.state);
  });
});
