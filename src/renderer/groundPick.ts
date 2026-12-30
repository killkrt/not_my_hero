import { terrainHeightAt } from '../simulation';
import type { Terrain } from '../simulation';

/** A position on the ground, in metres, as in the Simulation state. */
export interface GroundPoint {
  readonly x: number;
  readonly y: number;
}

/** A line of sight: where it starts and which way it goes. Sim (x, y) on the ground, plus height. */
export interface SightLine {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  /** Direction, of length 1. */
  readonly dirX: number;
  readonly dirY: number;
  readonly dirHeight: number;
}

const MAX_DISTANCE = 6000;
/** Shortest and longest stride along the line, in metres. */
const MIN_STRIDE = 0.25;
const MAX_STRIDE = 20;
/** Stride while the line is beside the map and not yet over it, in metres. */
const OFF_MAP_STRIDE = 4;

/**
 * The first point of the map that a line of sight meets: the ground, or the
 * surface of the water where the ground is under it. `null` if the line meets
 * neither, as when it points at the sky.
 *
 * It walks along the line in strides that shorten as the line nears the
 * surface, then closes in on the crossing.
 */
export function pickGround(terrain: Terrain, line: SightLine): GroundPoint | null {
  const { size, waterLevel } = terrain;

  /** Height of the line above the surface at `distance`, or `null` beside the map. */
  const clearance = (distance: number): number | null => {
    const x = line.x + line.dirX * distance;
    const y = line.y + line.dirY * distance;
    if (x < 0 || y < 0 || x > size || y > size) return null;
    const surface = Math.max(terrainHeightAt(terrain, x, y), waterLevel);
    return line.height + line.dirHeight * distance - surface;
  };

  let above = 0;
  let distance = 0;
  while (distance < MAX_DISTANCE) {
    const here = clearance(distance);
    if (here === null) {
      distance += OFF_MAP_STRIDE;
      continue;
    }
    if (here <= 0) break;
    above = distance;
    distance += Math.min(Math.max(here * 0.5, MIN_STRIDE), MAX_STRIDE);
  }
  if (distance >= MAX_DISTANCE) return null;

  // The crossing is between `above` and `distance`: halve the gap until it is tiny.
  let below = distance;
  for (let i = 0; i < 16; i++) {
    const middle = (above + below) / 2;
    const here = clearance(middle);
    if (here !== null && here > 0) above = middle;
    else below = middle;
  }

  const x = line.x + line.dirX * below;
  const y = line.y + line.dirY * below;
  if (x < 0 || y < 0 || x > size || y > size) return null;
  return { x, y };
}
