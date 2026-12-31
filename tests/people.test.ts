import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { Building, Terrain, WorldState } from '../src/simulation';

function campOf(state: WorldState): Building {
  const camps = state.buildings.filter((building) => building.type === 'camp');
  expect(camps.length).toBe(1);
  return camps[0];
}

function isWater(terrain: Terrain, cx: number, cy: number): boolean {
  return terrain.heights[cy * terrain.size + cx] < terrain.waterLevel;
}

/**
 * The cells a walker can get to from a spot over dry land, without ever being
 * further than `radius` from it. Walking over the Camp is allowed here.
 */
function landWithinWalk(terrain: Terrain, x: number, y: number, radius: number): Set<number> {
  const start = Math.floor(y) * terrain.size + Math.floor(x);
  const reached = new Set<number>([start]);
  const frontier = [start];
  while (frontier.length > 0) {
    const cell = frontier.pop()!;
    const cx = cell % terrain.size;
    const cy = Math.floor(cell / terrain.size);
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= terrain.size || ny >= terrain.size) continue;
      if (Math.hypot(nx + 0.5 - x, ny + 0.5 - y) > radius || isWater(terrain, nx, ny)) continue;
      const next = ny * terrain.size + nx;
      if (reached.has(next)) continue;
      reached.add(next);
      frontier.push(next);
    }
  }
  return reached;
}

/**
 * Whether a free position is inside the rectangle a Building stands on, or
 * within `margin` metres of it along the rectangle's own sides.
 */
function isInsideFootprint(building: Building, x: number, y: number, margin = 0): boolean {
  const dx = x - building.x;
  const dy = y - building.y;
  const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
  const across = -dx * Math.sin(building.rotation) + dy * Math.cos(building.rotation);
  return Math.abs(along) <= building.width / 2 + margin && Math.abs(across) <= building.depth / 2 + margin;
}

function countOn(points: readonly { x: number; y: number }[], cells: Set<number>, size: number): number {
  return points.filter((point) => cells.has(Math.floor(point.y) * size + Math.floor(point.x))).length;
}

describe('the starting People', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
    'has one Camp, on flat, dry land with woods and berry bushes within reach (seed %i)',
    (seed) => {
      const state = createWorld(seed).state;
      const { terrain, trees, berryBushes } = state;
      const camp = campOf(state);

      // Flat and dry: the land within 8 m of the Camp is all above the water and nearly level.
      let lowest = Infinity;
      let highest = -Infinity;
      for (let cy = Math.floor(camp.y - 8); cy <= Math.floor(camp.y + 8); cy++) {
        for (let cx = Math.floor(camp.x - 8); cx <= Math.floor(camp.x + 8); cx++) {
          expect(cx).toBeGreaterThanOrEqual(0);
          expect(cy).toBeGreaterThanOrEqual(0);
          expect(cx).toBeLessThan(terrain.size);
          expect(cy).toBeLessThan(terrain.size);
          const height = terrain.heights[cy * terrain.size + cx];
          lowest = Math.min(lowest, height);
          highest = Math.max(highest, height);
        }
      }
      expect(lowest).toBeGreaterThanOrEqual(terrain.waterLevel);
      expect(highest - lowest).toBeLessThan(2.5);

      // Within reach: a short walk over dry land leads to a wood to fell and to bushes to pick.
      const reach = landWithinWalk(terrain, camp.x, camp.y, 150);
      expect(countOn(trees, reach, terrain.size)).toBeGreaterThanOrEqual(20);
      expect(countOn(berryBushes, reach, terrain.size)).toBeGreaterThanOrEqual(3);
    },
  );

  it('has a Camp that holds the starting Wood and Berries', () => {
    expect(campOf(createWorld(1).state).resources).toEqual({ wood: 40, berries: 40 });
  });

  it('takes the starting Wood and Berries from the settings', () => {
    const state = createWorld(1, { camp: { startingWood: 7, startingBerries: 3 } }).state;

    expect(campOf(state).resources).toEqual({ wood: 7, berries: 3 });
  });

  it.each([1, 2, 3])('has the footprint of its Camp blocking walking and building (seed %i)', (seed) => {
    const state = createWorld(seed, { camp: { width: 9, depth: 5 } }).state;
    const { terrain, walkBlocked, buildBlocked } = state;
    const camp = campOf(state);
    expect(camp.width).toBe(9);
    expect(camp.depth).toBe(5);

    const isBlocked = (cx: number, cy: number) => {
      const cell = cy * terrain.size + cx;
      // A plain check: `expect` for each of a million cells takes seconds.
      if (buildBlocked[cell] !== walkBlocked[cell]) throw new Error(`cell (${cx}, ${cy}) is blocked in one way only`);
      return walkBlocked[cell] !== 0;
    };

    // Every position under the Camp, down to its very edge, is in a blocked cell.
    const along = { x: Math.cos(camp.rotation), y: Math.sin(camp.rotation) };
    for (let a = -4.5; a <= 4.5; a += 0.125) {
      for (let b = -2.5; b <= 2.5; b += 0.125) {
        const x = camp.x + a * along.x - b * along.y;
        const y = camp.y + a * along.y + b * along.x;
        if (!isBlocked(Math.floor(x), Math.floor(y))) throw new Error(`(${x}, ${y}) is under the Camp but not blocked`);
      }
    }

    // Away from the Camp, a cell is blocked exactly when it is water. A cell of
    // 1 m that touches the Camp has its centre less than 0.75 m from it.
    let wrong = 0;
    for (let cy = 0; cy < terrain.size; cy++) {
      for (let cx = 0; cx < terrain.size; cx++) {
        if (isInsideFootprint(camp, cx + 0.5, cy + 0.5, 0.75)) continue;
        if (isBlocked(cx, cy) !== isWater(terrain, cx, cy)) wrong++;
      }
    }
    expect(wrong).toBe(0);
  });

  it.each([1, 2, 3, 4, 5])('has 10 Villagers standing beside the Camp (seed %i)', (seed) => {
    const state = createWorld(seed).state;
    const { terrain, villagers } = state;
    const camp = campOf(state);

    expect(villagers.length).toBe(10);
    expect(new Set(villagers.map((villager) => villager.id)).size).toBe(10);
    expect(new Set(villagers.map((villager) => `${villager.x},${villager.y}`)).size).toBe(10);
    for (const villager of villagers) {
      expect(Math.hypot(villager.x - camp.x, villager.y - camp.y)).toBeLessThanOrEqual(15);
      expect(isInsideFootprint(camp, villager.x, villager.y)).toBe(false);
      expect(isWater(terrain, Math.floor(villager.x), Math.floor(villager.y))).toBe(false);
    }
  });

  it('takes the number of starting Villagers from the settings', () => {
    expect(createWorld(1, { villagers: { startingCount: 4 } }).state.villagers.length).toBe(4);
    expect(createWorld(1, { villagers: { startingCount: 300 } }).state.villagers.length).toBe(300);
  });

  it('has no People on a map with no dry land for a Camp', () => {
    const state = createWorld(1, { map: { size: 256, waterLevel: 1000 } }).state;

    expect(state.buildings.length).toBe(0);
    expect(state.villagers.length).toBe(0);
  });
});
