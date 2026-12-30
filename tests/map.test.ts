import { describe, expect, it } from 'vitest';
import { createWorld, terrainHeightAt } from '../src/simulation';
import type { Terrain } from '../src/simulation';

/** A cell is water when its height is below the fixed water level (spec, user story 5). */
function isWater(terrain: Terrain, cx: number, cy: number): boolean {
  return terrain.heights[cy * terrain.size + cx] < terrain.waterLevel;
}

function waterShare(terrain: Terrain): number {
  let water = 0;
  for (let i = 0; i < terrain.heights.length; i++) {
    if (terrain.heights[i] < terrain.waterLevel) water++;
  }
  return water / terrain.heights.length;
}

describe('generated map', () => {
  it('is 1024 x 1024 cells, each with a height, and has a water level', () => {
    const { terrain } = createWorld(1).state;

    expect(terrain.size).toBe(1024);
    expect(terrain.heights.length).toBe(1024 * 1024);
    expect(Number.isFinite(terrain.waterLevel)).toBe(true);
    for (let i = 0; i < terrain.heights.length; i++) {
      if (!Number.isFinite(terrain.heights[i])) throw new Error(`cell ${i} has no height`);
    }
  });

  it.each([1, 2, 3, 4, 5])('has hills, and water on a minor part of the land (seed %i)', (seed) => {
    const { terrain } = createWorld(seed).state;

    let lowest = Infinity;
    let highest = -Infinity;
    for (let i = 0; i < terrain.heights.length; i++) {
      const height = terrain.heights[i];
      if (height < lowest) lowest = height;
      if (height > highest) highest = height;
    }

    expect(highest - lowest).toBeGreaterThan(15);
    expect(highest).toBeGreaterThan(terrain.waterLevel + 10);
    expect(waterShare(terrain)).toBeGreaterThan(0.03);
    expect(waterShare(terrain)).toBeLessThan(0.45);
  });

  it('has trees on dry land, at free positions inside the map', () => {
    const { terrain, trees } = createWorld(1).state;

    expect(trees.length).toBeGreaterThan(1000);
    for (const tree of trees) {
      expect(tree.x).toBeGreaterThanOrEqual(0);
      expect(tree.x).toBeLessThan(terrain.size);
      expect(tree.y).toBeGreaterThanOrEqual(0);
      expect(tree.y).toBeLessThan(terrain.size);
      expect(isWater(terrain, Math.floor(tree.x), Math.floor(tree.y))).toBe(false);
    }
    expect(distinctOffsetsWithinCell(trees)).toBeGreaterThan(50);
  });

  it('has its trees standing in clusters (woods)', () => {
    const { terrain, trees } = createWorld(1).state;

    // Around a tree there are several times more trees than if trees were spread evenly.
    expect(crowding(trees, dryArea(terrain), 10)).toBeGreaterThan(2.5);
  });

  it('has berry bushes scattered over dry land, at free positions inside the map', () => {
    const { terrain, berryBushes } = createWorld(1).state;

    expect(berryBushes.length).toBeGreaterThan(100);
    for (const bush of berryBushes) {
      expect(bush.x).toBeGreaterThanOrEqual(0);
      expect(bush.x).toBeLessThan(terrain.size);
      expect(bush.y).toBeGreaterThanOrEqual(0);
      expect(bush.y).toBeLessThan(terrain.size);
      expect(isWater(terrain, Math.floor(bush.x), Math.floor(bush.y))).toBe(false);
    }
    expect(distinctOffsetsWithinCell(berryBushes)).toBeGreaterThan(50);
    // Around a bush there are about as many bushes as if bushes were spread evenly.
    expect(crowding(berryBushes, dryArea(terrain), 50)).toBeGreaterThan(0.6);
    expect(crowding(berryBushes, dryArea(terrain), 50)).toBeLessThan(1.4);
  });
});

describe('ground height at a free position', () => {
  const { terrain } = createWorld(3, { map: { size: 64 } }).state;
  const cell = (cx: number, cy: number) => terrain.heights[cy * terrain.size + cx];

  it('is the height of the cell at the centre of a cell', () => {
    expect(terrainHeightAt(terrain, 10.5, 20.5)).toBeCloseTo(cell(10, 20), 5);
  });

  it('blends smoothly between neighbouring cells', () => {
    expect(terrainHeightAt(terrain, 11, 20.5)).toBeCloseTo((cell(10, 20) + cell(11, 20)) / 2, 5);
    expect(terrainHeightAt(terrain, 11, 21)).toBeCloseTo(
      (cell(10, 20) + cell(11, 20) + cell(10, 21) + cell(11, 21)) / 4,
      5,
    );
  });

  it('holds the height of the outermost cells up to the edge of the map', () => {
    expect(terrainHeightAt(terrain, 0, 0)).toBeCloseTo(cell(0, 0), 5);
    expect(terrainHeightAt(terrain, 64, 64)).toBeCloseTo(cell(63, 63), 5);
  });
});

interface Point {
  readonly x: number;
  readonly y: number;
}

/** How many different places inside a cell the points sit at, to the nearest centimetre. */
function distinctOffsetsWithinCell(points: readonly Point[]): number {
  return new Set(points.map((point) => Math.round((point.x % 1) * 100))).size;
}

function dryArea(terrain: Terrain): number {
  return (1 - waterShare(terrain)) * terrain.heights.length;
}

/**
 * How crowded the points are: the mean number of other points within `radius`
 * of a point, divided by what that number would be if the same points were
 * spread evenly over `area`. About 1 for scattered points, well above 1 for
 * clustered ones.
 */
function crowding(points: readonly Point[], area: number, radius: number): number {
  let neighbours = 0;
  for (const point of points) {
    for (const other of points) {
      if (other !== point && Math.hypot(other.x - point.x, other.y - point.y) <= radius) neighbours++;
    }
  }
  const meanNeighbours = neighbours / points.length;
  const expectedIfSpreadEvenly = (points.length / area) * Math.PI * radius * radius;
  return meanNeighbours / expectedIfSpreadEvenly;
}
