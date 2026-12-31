import type { Grid } from './grid';
import type { Terrain } from './state';

/**
 * What a Zone may be used for. Milestone 1 has two of the seven Zone Types.
 *
 * To add one, put it at the end of this list. The compiler then asks for the rest: its colour in the Renderer
 * (`zoneColors`), its brush (`brushTools`) and its name in each language. The ground tint has room for two colours so
 * far, and says so when it gets more.
 */
export const zoneTypes = ['housing', 'foraging'] as const;
export type ZoneType = (typeof zoneTypes)[number];

/**
 * The Zone field of the hidden grid: which Zone Type, if any, each cell has.
 * Zones have no identity of their own; a Zone is simply the cells that share
 * a Zone Type.
 */
export interface ZoneField {
  /**
   * One code per cell, row by row: `cells[cy * size + cx]`. `NO_ZONE` (0) is a
   * cell outside every Zone; the other codes are in `zoneCodes`.
   */
  readonly cells: ArrayLike<number>;
  /**
   * Goes up each time at least one cell changes. A reader that keeps its own
   * picture of the field (the Renderer, a cache of building spots) compares
   * this number to know when to look at the cells again.
   */
  readonly revision: number;
}

/** The code of a cell that is in no Zone. */
export const NO_ZONE = 0;

/** The code each Zone Type has in `ZoneField.cells`: its place in `zoneTypes`, counted from 1. */
export const zoneCodes = Object.fromEntries(zoneTypes.map((type, index) => [type, index + 1])) as Readonly<Record<ZoneType, number>>;

/** The Zone field as the Simulation itself sees it: the same facts, but writable. */
export interface WritableZoneField {
  readonly cells: Uint8Array;
  revision: number;
}

/** The Zone field of a grid. Its cells are the grid's own `zones`, not a copy. */
export function createZoneField(grid: Grid): WritableZoneField {
  return { cells: grid.zones, revision: 0 };
}

/** The Zone Type at a ground position, or `null` where there is no Zone (or no map). */
export function zoneTypeAt(
  state: { readonly terrain: Terrain; readonly zones: ZoneField },
  x: number,
  y: number,
): ZoneType | null {
  const { size } = state.terrain;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (!(cx >= 0 && cy >= 0 && cx < size && cy < size)) return null;
  return zoneTypes[state.zones.cells[cy * size + cx] - 1] ?? null;
}

/**
 * Give the Zone with the given code to every land cell whose centre is within
 * `radius` of the centre of a stroke. Water cells are never zoned. `NO_ZONE`
 * as the code erases.
 */
export function stampZone(
  zones: WritableZoneField,
  terrain: Terrain,
  x: number,
  y: number,
  radius: number,
  code: number,
): void {
  const { size, heights, waterLevel } = terrain;
  const { cells } = zones;
  const radiusSquared = radius * radius;

  // Cell (cx, cy) has its centre at (cx + 0.5, cy + 0.5). Only cells on the map count.
  const firstX = Math.max(Math.ceil(x - radius - 0.5), 0);
  const lastX = Math.min(Math.floor(x + radius - 0.5), size - 1);
  const firstY = Math.max(Math.ceil(y - radius - 0.5), 0);
  const lastY = Math.min(Math.floor(y + radius - 0.5), size - 1);

  let changed = false;
  for (let cy = firstY; cy <= lastY; cy++) {
    const dy = cy + 0.5 - y;
    for (let cx = firstX; cx <= lastX; cx++) {
      const dx = cx + 0.5 - x;
      if (dx * dx + dy * dy > radiusSquared) continue;
      const cell = cy * size + cx;
      if (cells[cell] === code || heights[cell] < waterLevel) continue;
      cells[cell] = code;
      changed = true;
    }
  }
  if (changed) zones.revision += 1;
}
