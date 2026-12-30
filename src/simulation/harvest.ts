import { cellAt } from './grid';
import type { Grid } from './grid';
import { WalkingReach } from './reach';
import type { Resource } from './state';

/** Something that grows at one place: a tree or a berry bush. */
export interface Plant {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** What the workers of a hut gather: one kind of Plant, and the Resource it gives. */
export interface Harvest {
  readonly resource: Resource;
  /** Every plant there is, also those with nothing to give now. Always the same objects. */
  readonly plants: readonly Plant[];
  /** Whether a plant can give a unit of the Resource now. */
  isReady(plant: Plant): boolean;
  /** Take one unit of the Resource from a plant that is ready. */
  take(plant: Plant): void;
}

/**
 * The plants at most `radius` metres from a position that can be walked to
 * without going further away than that, the nearest first. A plant on an
 * island, or a long way round behind the water, is not one of them.
 */
export function plantsInReach(
  grid: Grid,
  centre: { readonly x: number; readonly y: number },
  radius: number,
  plants: readonly Plant[],
): Plant[] {
  const near: { plant: Plant; metres: number }[] = [];
  for (const plant of plants) {
    const metres = Math.sqrt((plant.x - centre.x) ** 2 + (plant.y - centre.y) ** 2);
    if (metres <= radius) near.push({ plant, metres });
  }
  if (near.length === 0) return [];

  const cells = new Set<number>();
  // One metre more, for a plant at the edge whose cell has its centre just outside.
  new WalkingReach(grid, radius + 1).forEachCell(centre.x, centre.y, (cell) => cells.add(cell));
  return near
    .filter(({ plant }) => cells.has(cellAt(grid, plant.x, plant.y)))
    .sort((a, b) => a.metres - b.metres || a.plant.id - b.plant.id)
    .map(({ plant }) => plant);
}
