import { cellAt, nearestWalkableCell } from './grid';
import type { Grid } from './grid';

/**
 * Finds what a Villager can walk to from a spot without going further than
 * `radius` from it: a wood across the water is not within reach.
 */
export class WalkingReach {
  private readonly side: number;
  private readonly seen: Uint8Array;
  private readonly queue: Int32Array;

  constructor(
    private readonly grid: Grid,
    private readonly radius: number,
  ) {
    this.side = 2 * Math.ceil(radius) + 1;
    this.seen = new Uint8Array(this.side * this.side);
    this.queue = new Int32Array(this.side * this.side);
  }

  /**
   * Call `visit` for every cell within reach of a position inside the map. The
   * position may be under a Building: the way then starts right beside it.
   */
  forEachCell(x: number, y: number, visit: (cell: number) => void): void {
    const { grid, radius, side, seen, queue } = this;
    const { size, walkBlocked } = grid;
    const half = (side - 1) / 2;
    const centreX = Math.floor(x);
    const centreY = Math.floor(y);
    const centre = cellAt(grid, x, y);
    const start = walkBlocked[centre] ? nearestWalkableCell(grid, x, y) : centre;
    if (start === null) return;

    // Flood outwards from the start over cells that can be walked on. Cells are
    // numbered inside a window of `side` x `side` cells around the position.
    seen.fill(0);
    let head = 0;
    let tail = 0;
    const flood = (wx: number, wy: number): void => {
      const cx = centreX + wx - half;
      const cy = centreY + wy - half;
      if (cx < 0 || cy < 0 || cx >= size || cy >= size) return;
      if (Math.hypot(wx - half, wy - half) > radius) return;
      const window = wy * side + wx;
      if (seen[window]) return;
      seen[window] = 1;
      const cell = cy * size + cx;
      if (walkBlocked[cell]) return;
      visit(cell);
      queue[tail++] = window;
    };
    const startX = start % size;
    flood(startX - centreX + half, (start - startX) / size - centreY + half);
    while (head < tail) {
      const window = queue[head++];
      const wx = window % side;
      const wy = (window - wx) / side;
      flood(wx + 1, wy);
      flood(wx - 1, wy);
      flood(wx, wy + 1);
      flood(wx, wy - 1);
    }
  }
}
