import { cellAt } from './grid';
import type { Grid } from './grid';
import type { TrailSettings } from './settings';
import type { Trails } from './state';

/** Every worn cell recovers once in this many steps, for all of them together. */
const STEPS_PER_ROUND = 20;

/**
 * The Trails of the hidden grid: how worn each cell is by the feet of
 * Villagers. The wear itself is the grid's own `trailWear`; every rule about
 * it is here.
 *
 * Recovering costs time only for the cells that are worn, never for the whole
 * map: the worn cells are kept in `STEPS_PER_ROUND` lists, and each step takes
 * care of one list, giving its cells the recovery of a whole round.
 */
export class TrailField {
  /** The Trails as the state shows them. */
  readonly state: Trails;

  /** The worn cells. A cell is always in the same list: number `cell % STEPS_PER_ROUND`. */
  private readonly wornCells: number[][] = Array.from({ length: STEPS_PER_ROUND }, () => []);
  /** 1 where the cell is in `wornCells`. */
  private readonly isListed: Uint8Array;
  private readonly wearLostPerRound: number;
  private nextList = 0;
  /** The least `metreCost` can be. */
  readonly cheapestMetre: number;

  constructor(
    private readonly settings: TrailSettings,
    stepSeconds: number,
    private readonly grid: Grid,
  ) {
    this.isListed = new Uint8Array(grid.trailWear.length);
    this.wearLostPerRound = settings.wearLostPerSecond * stepSeconds * STEPS_PER_ROUND;
    this.cheapestMetre = Math.min(1, 1 / settings.speedFactor);
    this.state = { wear: grid.trailWear, threshold: settings.threshold, maxWear: settings.maxWear };
  }

  /**
   * Someone walked `metres` metres on the cell under a free position inside
   * the map: wear it down. Ground that is blocked for walking never wears: a
   * Building may have risen under the walker, who is still on its way out.
   */
  wearDown(x: number, y: number, metres: number): void {
    const { grid, settings } = this;
    const cell = cellAt(grid, x, y);
    if (grid.walkBlocked[cell]) return;
    grid.trailWear[cell] = Math.min(grid.trailWear[cell] + metres * settings.wearPerMetre, settings.maxWear);
    if (!this.isListed[cell]) {
      this.isListed[cell] = 1;
      this.wornCells[cell % STEPS_PER_ROUND].push(cell);
    }
  }

  /** How many times its usual speed someone walks at on the cell under a free position inside the map. */
  speedFactorAt(x: number, y: number): number {
    const isTrail = this.grid.trailWear[cellAt(this.grid, x, y)] >= this.settings.threshold;
    return isTrail ? this.settings.speedFactor : 1;
  }

  /**
   * What one metre on a cell costs a route: 1 on untouched ground, and on a
   * Trail only the share of the time it takes to walk it there. In between it
   * goes down with the wear, so that walkers drawn to the same faint track
   * turn it into a Trail.
   */
  metreCost(cell: number): number {
    const { threshold, speedFactor } = this.settings;
    const wear = this.grid.trailWear[cell];
    if (wear >= threshold) return 1 / speedFactor;
    return 1 / (1 + (speedFactor - 1) * (wear / threshold));
  }

  /** Let the ground recover for one step. */
  advance(): void {
    const { isListed, wearLostPerRound } = this;
    const { trailWear } = this.grid;
    const cells = this.wornCells[this.nextList];
    this.nextList = (this.nextList + 1) % STEPS_PER_ROUND;

    let kept = 0;
    for (const cell of cells) {
      const wear = trailWear[cell] - wearLostPerRound;
      if (wear > 0) {
        trailWear[cell] = wear;
        cells[kept++] = cell;
      } else {
        trailWear[cell] = 0;
        isListed[cell] = 0;
      }
    }
    cells.length = kept;
  }
}
