import { cellAt, isInsideMap } from './grid';
import type { Grid } from './grid';
import type { MovementSettings } from './settings';
import type { TrailField } from './trails';

/**
 * A route over the ground as a flat list of waypoints: x0, y0, x1, y1, ...
 * The walker goes from where it stands straight to each waypoint in turn; the
 * last one is the destination.
 */
export type Path = number[];

const DIAGONAL = Math.SQRT2;
/** The eight neighbours of a cell: the four straight ones first, then the four diagonal ones. */
const NEIGHBOUR_X = [1, -1, 0, 0, 1, 1, -1, -1];
const NEIGHBOUR_Y = [0, 0, 1, -1, 1, -1, 1, -1];

/**
 * Finds routes on the hidden grid (ADR 0001), with A*.
 *
 * - A route never enters a cell blocked for walking (`grid.walkBlocked`: water
 *   and Building footprints), never leaves the map, and never cuts the corner
 *   of a blocked cell.
 * - A step costs its length, lowered by Trail wear and raised by the slope
 *   (`stepCost`). The cheapest route wins, so walkers go around steep ground,
 *   or out of their way to a Trail, when the detour is worth it.
 *
 * The blocked field is read at every search, so a footprint stamped later is
 * avoided from the next search on. To make some ground cheaper or dearer to
 * walk on, change `stepCost` and keep `cheapestMetre`
 * true: it must never be more than the cheapest possible cost of one metre.
 *
 * One search touches only the cells it explores. The working fields are as
 * large as the map but are never cleared: each search marks the cells it uses
 * with its own number.
 */
export class Pathfinder {
  private readonly size: number;
  /** Cost of the cheapest metre a route can have. The search relies on it to stay exact. */
  private readonly cheapestMetre: number;

  // Working fields, one entry per cell, made on the first search.
  private costSoFar!: Float32Array;
  private cameFrom!: Int32Array;
  /** The number of the search that last gave the cell a cost. */
  private reachedIn!: Uint32Array;
  /** The number of the search that last settled the cell's cheapest cost. */
  private settledIn!: Uint32Array;
  private search = 0;
  /** Cells explored by all the searches since the step began. */
  private exploredThisStep = 0;

  // The cells still to explore, as a binary heap ordered by estimated total cost.
  private heapCell = new Int32Array(1024);
  private heapEstimate = new Float32Array(1024);
  private heapLength = 0;

  constructor(
    private readonly grid: Grid,
    private readonly settings: MovementSettings,
    private readonly trails: TrailField,
  ) {
    this.size = grid.size;
    this.cheapestMetre = trails.cheapestMetre;
  }

  /** A new step begins: there is time for searches again. */
  beginStep(): void {
    this.exploredThisStep = 0;
  }

  /** Whether this step has done all the searching it has time for. Ask again at the next one. */
  get isBusy(): boolean {
    return this.exploredThisStep >= this.settings.searchedCellsPerStep;
  }

  /**
   * The cheapest route from one free position to another, or null when there
   * is none: the destination is blocked or outside the map, it cannot be
   * reached, or reaching it would take exploring more than `maxCells` cells.
   *
   * The start may be on a blocked cell (a Building may rise under a Villager);
   * the route then leads out of it.
   */
  findPath(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    maxCells: number = this.settings.maxSearchedCells,
  ): Path | null {
    const { grid, size } = this;
    if (!isInsideMap(grid, fromX, fromY) || !isInsideMap(grid, toX, toY)) return null;
    const start = cellAt(grid, fromX, fromY);
    const goal = cellAt(grid, toX, toY);
    if (grid.walkBlocked[goal]) return null;
    // Across the water: known without searching.
    if (grid.landmass[start] !== grid.landmass[goal]) return null;
    if (start === goal) return [toX, toY];

    this.beginSearch();
    const { costSoFar, cameFrom, reachedIn, settledIn, search } = this;
    const { walkBlocked } = grid;
    const goalX = goal % size;
    const goalY = (goal - goalX) / size;

    costSoFar[start] = 0;
    cameFrom[start] = -1;
    reachedIn[start] = search;
    this.push(start, this.estimate(start % size, (start - (start % size)) / size, goalX, goalY));

    let explored = 0;
    while (this.heapLength > 0) {
      const cell = this.pop();
      if (settledIn[cell] === search) continue;
      settledIn[cell] = search;
      if (cell === goal) return this.trace(goal, toX, toY);
      this.exploredThisStep += 1;
      if (++explored > maxCells) return null;

      const cx = cell % size;
      const cy = (cell - cx) / size;
      for (let direction = 0; direction < 8; direction++) {
        const nx = cx + NEIGHBOUR_X[direction];
        const ny = cy + NEIGHBOUR_Y[direction];
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const next = ny * size + nx;
        if (walkBlocked[next] || settledIn[next] === search) continue;
        const diagonal = direction >= 4;
        // No cutting corners: a diagonal step needs both cells beside it free.
        if (diagonal && (walkBlocked[cy * size + nx] || walkBlocked[ny * size + cx])) continue;

        const cost = costSoFar[cell] + this.stepCost(cell, next, diagonal ? DIAGONAL : 1);
        if (reachedIn[next] === search && cost >= costSoFar[next]) continue;
        costSoFar[next] = cost;
        cameFrom[next] = cell;
        reachedIn[next] = search;
        this.push(next, cost + this.estimate(nx, ny, goalX, goalY));
      }
    }
    return null;
  }

  /**
   * What it costs to step from one cell to a neighbour `distance` metres away:
   * the distance, less on worn ground, raised by the square of the slope, so
   * that gentle ground is nearly free and steep ground is dear.
   */
  private stepCost(from: number, to: number, distance: number): number {
    const climb = this.grid.heights[to] - this.grid.heights[from];
    return distance * this.trails.metreCost(to) + (this.settings.slopeCost * climb * climb) / distance;
  }

  /** The least a route from a cell to the goal can cost: the straight way, at the cheapest cost. */
  private estimate(cx: number, cy: number, goalX: number, goalY: number): number {
    const dx = Math.abs(goalX - cx);
    const dy = Math.abs(goalY - cy);
    const straight = Math.abs(dx - dy);
    const diagonal = Math.min(dx, dy);
    return (straight + diagonal * DIAGONAL) * this.cheapestMetre;
  }

  /** The route that led to the goal: the centre of each cell on the way, then the destination itself. */
  private trace(goal: number, toX: number, toY: number): Path {
    const { size, cameFrom } = this;
    const cells: number[] = [];
    // The goal cell and the start cell are left out: the walker is already in
    // the start cell, and in the goal cell it goes straight to the destination.
    for (let cell = cameFrom[goal]; cameFrom[cell] !== -1; cell = cameFrom[cell]) cells.push(cell);

    const path: Path = [];
    for (let i = cells.length - 1; i >= 0; i--) {
      const cx = cells[i] % size;
      path.push(cx + 0.5, (cells[i] - cx) / size + 0.5);
    }
    path.push(toX, toY);
    return path;
  }

  private beginSearch(): void {
    if (!this.costSoFar) {
      const cells = this.size * this.size;
      this.costSoFar = new Float32Array(cells);
      this.cameFrom = new Int32Array(cells);
      this.reachedIn = new Uint32Array(cells);
      this.settledIn = new Uint32Array(cells);
    }
    this.search += 1;
    this.heapLength = 0;
  }

  private push(cell: number, estimate: number): void {
    if (this.heapLength === this.heapCell.length) {
      const cells = new Int32Array(this.heapLength * 2);
      const estimates = new Float32Array(this.heapLength * 2);
      cells.set(this.heapCell);
      estimates.set(this.heapEstimate);
      this.heapCell = cells;
      this.heapEstimate = estimates;
    }
    const { heapCell, heapEstimate } = this;
    let slot = this.heapLength++;
    while (slot > 0) {
      const parent = (slot - 1) >> 1;
      if (heapEstimate[parent] <= estimate) break;
      heapCell[slot] = heapCell[parent];
      heapEstimate[slot] = heapEstimate[parent];
      slot = parent;
    }
    heapCell[slot] = cell;
    heapEstimate[slot] = estimate;
  }

  private pop(): number {
    const { heapCell, heapEstimate } = this;
    const top = heapCell[0];
    const length = --this.heapLength;
    const cell = heapCell[length];
    const estimate = heapEstimate[length];
    let slot = 0;
    for (;;) {
      let child = 2 * slot + 1;
      if (child >= length) break;
      if (child + 1 < length && heapEstimate[child + 1] < heapEstimate[child]) child++;
      if (heapEstimate[child] >= estimate) break;
      heapCell[slot] = heapCell[child];
      heapEstimate[slot] = heapEstimate[child];
      slot = child;
    }
    heapCell[slot] = cell;
    heapEstimate[slot] = estimate;
    return top;
  }
}
