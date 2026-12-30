import type { ZoneField } from './zones';

/**
 * The read-only state of a world: everything the Renderer and the HUD may
 * know. Only the Simulation changes it.
 *
 * Ground positions are in metres: `x` runs east, `y` runs south, both from 0
 * to `terrain.size`. Height is a separate, vertical number. A hidden-grid cell
 * is 1 m wide, so cell (cx, cy) covers x in [cx, cx + 1) and y in [cy, cy + 1).
 */
export interface WorldState {
  /** How many fixed steps the world has advanced since it was created. */
  readonly step: number;
  readonly clock: Clock;
  readonly terrain: Terrain;
  readonly trees: readonly Tree[];
  readonly berryBushes: readonly BerryBush[];
  /** Which Zone Type, if any, each cell of the hidden grid has. */
  readonly zones: ZoneField;
}

/**
 * The clock of the world. A Day starts at dawn and ends with the night.
 */
export interface Clock {
  /** The number of the current Day. The world starts on day 1. */
  readonly day: number;
  /** How far the current Day has gone, from 0 (dawn) up to, but never reaching, 1 (the next dawn). */
  readonly timeOfDay: number;
  /** Whether it is night now. */
  readonly isNight: boolean;
  /** The time of day at which the night begins. The night lasts from then to the end of the Day. */
  readonly nightStart: number;
}

export interface Terrain {
  /** Cells per side of the square map. Cells are 1 m wide. */
  readonly size: number;
  /** Height in metres at each cell centre, row by row: `heights[cy * size + cx]`. */
  readonly heights: ArrayLike<number>;
  /** Fixed level in metres. A cell lower than this is water. */
  readonly waterLevel: number;
}

export interface Tree {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export interface BerryBush {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}
