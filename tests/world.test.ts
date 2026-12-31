import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorld } from '../src/simulation';

describe('creating a world', () => {
  it('gives an identical world for the same seed', () => {
    const first = createWorld(7).state;
    const second = createWorld(7).state;

    expect(second.terrain.waterLevel).toBe(first.terrain.waterLevel);
    expect(second.terrain.heights).toEqual(first.terrain.heights);
    expect(second.trees).toEqual(first.trees);
    expect(second.berryBushes).toEqual(first.berryBushes);
  });

  it('gives a different map for a different seed', () => {
    const first = createWorld(7).state;
    const second = createWorld(8).state;

    expect(second.terrain.heights).not.toEqual(first.terrain.heights);
    expect(second.trees).not.toEqual(first.trees);
    expect(second.berryBushes).not.toEqual(first.berryBushes);
  });

  it('follows the settings it is given and keeps the defaults for the rest', () => {
    const { terrain, trees, berryBushes } = createWorld(7, {
      map: { size: 256, berryBushesPerSquareKm: 0 },
    }).state;

    expect(terrain.size).toBe(256);
    expect(terrain.heights.length).toBe(256 * 256);
    expect(berryBushes.length).toBe(0);
    expect(trees.length).toBeGreaterThan(0);
    expect(terrain.waterLevel).toBe(createWorld(7).state.terrain.waterLevel);
  });

  it('puts the water at the level in the settings', () => {
    const { terrain, trees, berryBushes } = createWorld(7, { map: { size: 256, waterLevel: 1000 } }).state;

    expect(terrain.waterLevel).toBe(1000);
    expect(trees.length).toBe(0);
    expect(berryBushes.length).toBe(0);
  });
});

describe('advancing a world', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('moves it forward by exactly one step each time', () => {
    const world = createWorld(7, { map: { size: 256 } });
    expect(world.state.step).toBe(0);

    world.advance();
    expect(world.state.step).toBe(1);

    world.advance();
    world.advance();
    expect(world.state.step).toBe(3);
  });

  it('never consults the system clock or the global random source', () => {
    const forbidden = (name: string) => () => {
      throw new Error(`the Simulation used ${name}`);
    };
    vi.spyOn(Math, 'random').mockImplementation(forbidden('Math.random'));
    vi.spyOn(Date, 'now').mockImplementation(forbidden('Date.now'));
    vi.spyOn(performance, 'now').mockImplementation(forbidden('performance.now'));

    const world = createWorld(7, { map: { size: 256 } });
    for (let step = 0; step < 10; step++) world.advance();

    expect(world.state.step).toBe(10);
  });
});
