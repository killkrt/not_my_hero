import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorld, terrainHeightAt } from '../src/simulation';
import type { Building, Terrain, World, WorldState } from '../src/simulation';

function campOf(state: WorldState): Building {
  const camp = state.buildings.find((building) => building.type === 'camp');
  if (!camp) throw new Error('this world has no Camp');
  return camp;
}

function isWater(terrain: Terrain, cx: number, cy: number): boolean {
  return terrain.heights[cy * terrain.size + cx] < terrain.waterLevel;
}

/** Whether a free position is inside the rectangle a Building stands on. */
function isInsideFootprint(building: Building, x: number, y: number): boolean {
  const dx = x - building.x;
  const dy = y - building.y;
  const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
  const across = -dx * Math.sin(building.rotation) + dy * Math.cos(building.rotation);
  return Math.abs(along) <= building.width / 2 && Math.abs(across) <= building.depth / 2;
}

function waterCellsWithin(terrain: Terrain, x: number, y: number, radius: number): number {
  let count = 0;
  for (let cy = Math.max(0, Math.floor(y - radius)); cy <= Math.min(terrain.size - 1, Math.floor(y + radius)); cy++) {
    for (let cx = Math.max(0, Math.floor(x - radius)); cx <= Math.min(terrain.size - 1, Math.floor(x + radius)); cx++) {
      if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y) <= radius && isWater(terrain, cx, cy)) count++;
    }
  }
  return count;
}

describe('Villagers with nothing to do', () => {
  it('are idle, and stroll near the Camp instead of standing still', () => {
    const world = createWorld(1);
    const { villagers } = world.state;
    const camp = campOf(world.state);
    const walked = villagers.map(() => 0);
    let furthestFromCamp = 0;

    // Two minutes of game time.
    for (let step = 0; step < 1200; step++) {
      const before = villagers.map((villager) => ({ x: villager.x, y: villager.y }));
      world.advance();
      villagers.forEach((villager, index) => {
        expect(villager.activity).toBe('idle');
        walked[index] += Math.hypot(villager.x - before[index].x, villager.y - before[index].y);
        furthestFromCamp = Math.max(furthestFromCamp, Math.hypot(villager.x - camp.x, villager.y - camp.y));
      });
    }

    for (const metres of walked) expect(metres).toBeGreaterThan(20);
    expect(furthestFromCamp).toBeLessThan(40);
  });

  it('walk at the speed in the settings, and never jump', () => {
    // On a Trail they would walk faster: see trails.test.ts.
    const world = createWorld(1, { stepSeconds: 0.1, villagers: { walkSpeed: 2 }, trails: { speedFactor: 1 } });
    const { villagers } = world.state;
    let longestStep = 0;

    for (let step = 0; step < 600; step++) {
      const before = villagers.map((villager) => ({ x: villager.x, y: villager.y }));
      world.advance();
      villagers.forEach((villager, index) => {
        longestStep = Math.max(longestStep, Math.hypot(villager.x - before[index].x, villager.y - before[index].y));
      });
    }

    // 2 m/s for 0.1 s is 0.2 m.
    expect(longestStep).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(longestStep).toBeGreaterThan(0.19);
  });
});

describe('Villagers walking for a long time', () => {
  // Fast walkers that stroll far and hardly pause, on maps where the Camp is near water:
  // their routes have to go around the water and around the Camp.
  const settings = {
    villagers: { startingCount: 30, walkSpeed: 5, strollRadius: 90, strollMinPauseSeconds: 0, strollMaxPauseSeconds: 1 },
  };

  /** Advance the world step by step, checking every Villager at every step. Returns the cells they stood on. */
  function walkAndWatch(world: World, steps: number): Set<number> {
    const { terrain, villagers } = world.state;
    const camp = campOf(world.state);
    const visited = new Set<number>();
    for (let step = 0; step < steps; step++) {
      world.advance();
      for (const villager of villagers) {
        const inside = villager.x >= 0 && villager.y >= 0 && villager.x < terrain.size && villager.y < terrain.size;
        if (!inside) throw new Error(`step ${step}: Villager ${villager.id} is outside the map`);
        const cx = Math.floor(villager.x);
        const cy = Math.floor(villager.y);
        if (isWater(terrain, cx, cy)) throw new Error(`step ${step}: Villager ${villager.id} is on water`);
        if (isInsideFootprint(camp, villager.x, villager.y)) {
          throw new Error(`step ${step}: Villager ${villager.id} is inside the Camp`);
        }
        visited.add(cy * terrain.size + cx);
      }
    }
    return visited;
  }

  it.each([1, 5, 13, 18])('are never on water or inside the Camp (seed %i)', (seed) => {
    const world = createWorld(seed, settings);
    const camp = campOf(world.state);
    expect(waterCellsWithin(world.state.terrain, camp.x, camp.y, 90)).toBeGreaterThan(500);

    const visited = walkAndWatch(world, 6000);

    // They really did get around: the test would mean little if they had stayed put.
    expect(visited.size).toBeGreaterThan(3000);
  });

  it.each([4, 9])('are never outside the map, even when it is smaller than their stroll (seed %i)', (seed) => {
    const world = createWorld(seed, {
      villagers: { ...settings.villagers, strollRadius: 130 },
      map: { size: 128 },
    });
    const { terrain } = world.state;
    const camp = campOf(world.state);
    // The stroll reaches past every edge of the map.
    expect(Math.max(camp.x, camp.y, terrain.size - camp.x, terrain.size - camp.y)).toBeLessThan(130);

    const visited = walkAndWatch(world, 6000);

    expect(visited.size).toBeGreaterThan(3000);
    // They walked right up to the edge of the map.
    const atTheEdge = [...visited].filter((cell) => {
      const cx = cell % terrain.size;
      const cy = Math.floor(cell / terrain.size);
      return cx === 0 || cy === 0 || cx === terrain.size - 1 || cy === terrain.size - 1;
    });
    expect(atTheEdge.length).toBeGreaterThan(0);
  });
});

describe('Villagers choosing a route', () => {
  /**
   * How steep the ground under the Villagers' feet is over a long run: the
   * mean of the squared slope, weighted by the distance walked.
   */
  function steepnessWalked(seed: number, slopeCost: number): number {
    const world = createWorld(seed, {
      villagers: { startingCount: 30, walkSpeed: 5, strollRadius: 90, strollMinPauseSeconds: 0, strollMaxPauseSeconds: 1 },
      movement: { slopeCost },
    });
    const { terrain, villagers } = world.state;
    let metres = 0;
    let steepness = 0;
    for (let step = 0; step < 4000; step++) {
      const before = villagers.map((villager) => ({ x: villager.x, y: villager.y }));
      world.advance();
      villagers.forEach((villager, index) => {
        const distance = Math.hypot(villager.x - before[index].x, villager.y - before[index].y);
        if (distance === 0) return;
        const climb =
          terrainHeightAt(terrain, villager.x, villager.y) - terrainHeightAt(terrain, before[index].x, before[index].y);
        metres += distance;
        steepness += (climb * climb) / distance;
      });
    }
    return steepness / metres;
  }

  it.each([1, 2, 3])('go around steep slopes when slopes cost more (seed %i)', (seed) => {
    const whenSlopesAreFree = steepnessWalked(seed, 0);
    const whenSlopesAreDear = steepnessWalked(seed, 100);

    expect(whenSlopesAreDear).toBeLessThan(whenSlopesAreFree * 0.75);
  });
});

describe('the same seed', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives the same People, doing the same things, step after step', () => {
    const first = createWorld(11);
    const second = createWorld(11);
    expect(second.state.buildings).toEqual(first.state.buildings);
    expect(second.state.villagers).toEqual(first.state.villagers);

    for (let step = 0; step < 900; step++) {
      first.advance();
      second.advance();
    }

    expect(second.state.villagers).toEqual(first.state.villagers);
    expect(second.state.walkBlocked).toEqual(first.state.walkBlocked);
    expect(second.state.buildBlocked).toEqual(first.state.buildBlocked);
    // And the Villagers did move in the meantime.
    expect(first.state.villagers).not.toEqual(createWorld(11).state.villagers);
  });

  it('gives a different People on a different map', () => {
    const first = createWorld(11).state;
    const second = createWorld(12).state;

    expect(second.buildings).not.toEqual(first.buildings);
    expect(second.villagers).not.toEqual(first.villagers);
  });

  it('never consults the system clock or the global random source while Villagers walk', () => {
    const forbidden = (name: string) => () => {
      throw new Error(`the Simulation used ${name}`);
    };
    vi.spyOn(Math, 'random').mockImplementation(forbidden('Math.random'));
    vi.spyOn(Date, 'now').mockImplementation(forbidden('Date.now'));
    vi.spyOn(performance, 'now').mockImplementation(forbidden('performance.now'));

    const world = createWorld(11);
    const start = world.state.villagers.map((villager) => ({ x: villager.x, y: villager.y }));
    for (let step = 0; step < 600; step++) world.advance();

    const moved = world.state.villagers.filter((villager, index) => villager.x !== start[index].x);
    expect(moved.length).toBeGreaterThan(0);
  });
});
