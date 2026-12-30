import type { Random } from './random';
import type { MapSettings } from './settings';

/**
 * The hidden grid (ADR 0001): the per-cell fields under the free-form world.
 * Cell (cx, cy) is at index `cy * size + cx` in every field.
 *
 * Fields added by later work belong here too, side by side with the ones below.
 */
export interface Grid {
  /** Cells per side. Cells are 1 m wide. */
  readonly size: number;
  /** Height in metres at each cell centre. */
  readonly heights: Float32Array;
  /** 1 where no Villager can walk: water and Building footprints. */
  readonly walkBlocked: Uint8Array;
  /** 1 where no Building can stand: water and Building footprints. */
  readonly buildBlocked: Uint8Array;
  /** The Zone Type of each cell, as a code: see `zones.ts`. 0 where there is no Zone. */
  readonly zones: Uint8Array;
  /** How worn each cell is by walking, 0 where it is untouched: see `trails.ts`. */
  readonly trailWear: Float32Array;
  /**
   * Which piece of dry land each cell belongs to, as a number from 1 up; 0 on
   * water. There is a way on foot between two cells exactly when they have the
   * same number, so nobody needs to search for a route that does not exist.
   * Buildings do not change this: each stands clear of water and of the others
   * (see `SiteChooser`), so there is always a way around it.
   */
  readonly landmass: Uint32Array;
}

/** The grid of a new map: water blocks walking and building, the rest is free. */
export function createGrid(settings: MapSettings, heights: Float32Array): Grid {
  const { size, waterLevel } = settings;
  const walkBlocked = new Uint8Array(size * size);
  const buildBlocked = new Uint8Array(size * size);
  for (let cell = 0; cell < heights.length; cell++) {
    if (heights[cell] < waterLevel) {
      walkBlocked[cell] = 1;
      buildBlocked[cell] = 1;
    }
  }
  return {
    size,
    heights,
    walkBlocked,
    buildBlocked,
    zones: new Uint8Array(size * size),
    trailWear: new Float32Array(size * size),
    landmass: findLandmasses(size, walkBlocked),
  };
}

/**
 * Number the pieces of land that water keeps apart. Cells that only touch at a
 * corner are apart: a route never cuts the corner of a blocked cell.
 */
function findLandmasses(size: number, isWater: Uint8Array): Uint32Array {
  const landmass = new Uint32Array(size * size);
  const queue = new Int32Array(size * size);
  let count = 0;
  for (let first = 0; first < landmass.length; first++) {
    if (isWater[first] || landmass[first]) continue;
    count += 1;
    landmass[first] = count;
    queue[0] = first;
    let head = 0;
    let tail = 1;
    const visit = (cell: number): void => {
      if (isWater[cell] || landmass[cell]) return;
      landmass[cell] = count;
      queue[tail++] = cell;
    };
    while (head < tail) {
      const cell = queue[head++];
      const cx = cell % size;
      if (cx > 0) visit(cell - 1);
      if (cx < size - 1) visit(cell + 1);
      if (cell >= size) visit(cell - size);
      if (cell < landmass.length - size) visit(cell + size);
    }
  }
  return landmass;
}

/** Whether a free position is inside the map. */
export function isInsideMap(grid: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.size && y < grid.size;
}

/** The cell under a free position inside the map. */
export function cellAt(grid: Grid, x: number, y: number): number {
  return Math.floor(y) * grid.size + Math.floor(x);
}

/**
 * The cell nearest to a position that can be walked on, on the same landmass.
 * Null when there is none within reach of a large Building.
 */
export function nearestWalkableCell(grid: Grid, x: number, y: number): number | null {
  const landmass = grid.landmass[cellAt(grid, x, y)];
  const centreX = Math.floor(x);
  const centreY = Math.floor(y);
  let nearest: number | null = null;
  let nearestDistance = Infinity;
  // Look at one square ring of cells after another, until the next can hold nothing nearer.
  for (let ring = 1; ring <= 32 && nearestDistance > ring - 1; ring++) {
    for (let cy = Math.max(centreY - ring, 0); cy <= Math.min(centreY + ring, grid.size - 1); cy++) {
      const isWholeRow = Math.abs(cy - centreY) === ring;
      for (let cx = centreX - ring; cx <= centreX + ring; cx += isWholeRow ? 1 : 2 * ring) {
        if (cx < 0 || cx >= grid.size) continue;
        const cell = cy * grid.size + cx;
        if (grid.walkBlocked[cell] || grid.landmass[cell] !== landmass) continue;
        const dx = cx + 0.5 - x;
        const dy = cy + 0.5 - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance >= nearestDistance) continue;
        nearest = cell;
        nearestDistance = distance;
      }
    }
  }
  return nearest;
}

/**
 * The rectangle of ground a Building stands on: centred on (x, y), `width`
 * metres along its axis and `depth` metres across it. The axis is a direction
 * of length 1, so a footprint can be turned any way without trigonometry (which
 * is not the same on every machine); `rotationOf` gives the matching angle.
 */
export interface Footprint {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly depth: number;
  readonly axisX: number;
  readonly axisY: number;
}

/** A random direction of length 1. No trigonometry, so it is the same on every machine. */
export function pickDirection(random: Random): { x: number; y: number } {
  for (;;) {
    const x = random.next() * 2 - 1;
    const y = random.next() * 2 - 1;
    const lengthSquared = x * x + y * y;
    if (lengthSquared > 1 || lengthSquared < 0.01) continue;
    const length = Math.sqrt(lengthSquared);
    return { x: x / length, y: y / length };
  }
}

/** The angle of an axis in radians: 0 points east (+x), a quarter turn points south (+y). */
export function rotationOf(axisX: number, axisY: number): number {
  return Math.atan2(axisY, axisX);
}

/**
 * Call `visit` for every cell the footprint touches, however little. Cells
 * outside the map are skipped.
 *
 * Taking every touched cell, not only those with their centre inside, means
 * that no free position on an untouched cell is under the Building.
 */
export function forEachFootprintCell(grid: Grid, footprint: Footprint, visit: (cell: number) => void): void {
  const { size } = grid;
  const { x, y, width, depth, axisX, axisY } = footprint;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  // How far the footprint reaches from its centre along the map's x and y, and
  // how far a cell reaches from its own centre along the footprint's two sides.
  const reachX = halfWidth * Math.abs(axisX) + halfDepth * Math.abs(axisY);
  const reachY = halfWidth * Math.abs(axisY) + halfDepth * Math.abs(axisX);
  const cellReach = 0.5 * (Math.abs(axisX) + Math.abs(axisY));

  const firstX = Math.max(0, Math.floor(x - reachX));
  const lastX = Math.min(size - 1, Math.floor(x + reachX));
  const firstY = Math.max(0, Math.floor(y - reachY));
  const lastY = Math.min(size - 1, Math.floor(y + reachY));
  for (let cy = firstY; cy <= lastY; cy++) {
    for (let cx = firstX; cx <= lastX; cx++) {
      // Inside the loop bounds the cell already overlaps the footprint along
      // the map's x and y. Two rectangles touch when they also overlap along
      // both sides of the turned one.
      const dx = cx + 0.5 - x;
      const dy = cy + 0.5 - y;
      const along = dx * axisX + dy * axisY;
      const across = dy * axisX - dx * axisY;
      if (Math.abs(along) <= halfWidth + cellReach && Math.abs(across) <= halfDepth + cellReach) {
        visit(cy * size + cx);
      }
    }
  }
}

/** Stamp a Building's footprint onto the grid: its cells now block walking and building, and lose any Trail. */
export function stampFootprint(grid: Grid, footprint: Footprint): void {
  forEachFootprintCell(grid, footprint, (cell) => {
    grid.walkBlocked[cell] = 1;
    grid.buildBlocked[cell] = 1;
    grid.trailWear[cell] = 0;
  });
}
