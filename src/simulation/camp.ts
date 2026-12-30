import { rotationOf, stampFootprint } from './grid';
import type { Grid } from './grid';
import type { Random } from './random';
import type { CampSettings, MapSettings } from './settings';
import type { Building } from './state';

interface Spot {
  readonly x: number;
  readonly y: number;
}

/**
 * Found the Camp of a new People: choose its place, turn it a random way,
 * stamp its footprint on the grid and fill it with the starting Resources.
 *
 * Returns null when the map has no place for a Camp (see `chooseCampSite`).
 */
export function foundCamp(
  id: number,
  settings: CampSettings,
  map: MapSettings,
  grid: Grid,
  trees: readonly Spot[],
  berryBushes: readonly Spot[],
  random: Random,
): Building | null {
  const site = chooseCampSite(settings, map, grid, trees, berryBushes, random);
  if (!site) return null;

  const axis = pickDirection(random);
  const { width, depth } = settings;
  stampFootprint(grid, { x: site.x, y: site.y, width, depth, axisX: axis.x, axisY: axis.y });
  return {
    id,
    type: 'camp',
    x: site.x,
    y: site.y,
    rotation: rotationOf(axis.x, axis.y),
    width,
    depth,
    resources: { wood: settings.startingWood, berries: settings.startingBerries },
  };
}

/** A random direction of length 1. No trigonometry, so it is the same on every machine. */
function pickDirection(random: Random): Spot {
  for (;;) {
    const x = random.next() * 2 - 1;
    const y = random.next() * 2 - 1;
    const lengthSquared = x * x + y * y;
    if (lengthSquared > 1 || lengthSquared < 0.01) continue;
    const length = Math.sqrt(lengthSquared);
    return { x: x / length, y: y / length };
  }
}

/**
 * Choose where the Camp of a new People stands: in a clearing that is dry,
 * nearly level and free of plants, with as many trees and berry bushes as
 * wanted within walking reach, and rather near the middle of the map.
 *
 * Returns null when the map has no such clearing (for example, when it is all
 * water); that world then starts with no People.
 */
function chooseCampSite(
  settings: CampSettings,
  map: MapSettings,
  grid: Grid,
  trees: readonly Spot[],
  berryBushes: readonly Spot[],
  random: Random,
): Spot | null {
  const { size } = grid;
  const margin = Math.ceil(settings.clearingRadius) + 1;
  if (size <= 2 * margin) return null;

  const plants = new PlantCells(grid, trees, berryBushes);
  const reach = new WalkingReach(grid, settings.reach);

  let best: Spot | null = null;
  let bestScore = -Infinity;
  for (let site = 0; site < settings.sitesTried; site++) {
    const x = margin + random.next() * (size - 2 * margin);
    const y = margin + random.next() * (size - 2 * margin);
    if (!isClearing(settings, map, grid, plants, x, y)) continue;

    const found = reach.countPlants(plants, x, y);
    const fromMiddle = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
    const score =
      share(found.trees, settings.treesWanted) +
      share(found.berryBushes, settings.berryBushesWanted) -
      settings.middlePull * fromMiddle;
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }
  return best;
}

/** How much of what is wanted was found, from 0 to 1. */
function share(found: number, wanted: number): number {
  return wanted > 0 ? Math.min(found / wanted, 1) : 1;
}

function isClearing(
  settings: CampSettings,
  map: MapSettings,
  grid: Grid,
  plants: PlantCells,
  x: number,
  y: number,
): boolean {
  const { size, heights } = grid;
  const radius = settings.clearingRadius;
  const dryHeight = map.waterLevel + map.shoreMargin;
  let lowest = Infinity;
  let highest = -Infinity;
  for (let cy = Math.floor(y - radius); cy <= Math.floor(y + radius); cy++) {
    for (let cx = Math.floor(x - radius); cx <= Math.floor(x + radius); cx++) {
      if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y) > radius) continue;
      const cell = cy * size + cx;
      const height = heights[cell];
      if (height < dryHeight || plants.kind[cell] !== NO_PLANT) return false;
      if (height < lowest) lowest = height;
      if (height > highest) highest = height;
      if (highest - lowest > settings.maxHeightDifference) return false;
    }
  }
  return true;
}

const NO_PLANT = 0;
const TREE = 1;
const BERRY_BUSH = 2;

/** Which cells hold a tree or a berry bush. */
class PlantCells {
  readonly kind: Uint8Array;

  constructor(grid: Grid, trees: readonly Spot[], berryBushes: readonly Spot[]) {
    this.kind = new Uint8Array(grid.size * grid.size);
    for (const tree of trees) this.kind[Math.floor(tree.y) * grid.size + Math.floor(tree.x)] = TREE;
    for (const bush of berryBushes) this.kind[Math.floor(bush.y) * grid.size + Math.floor(bush.x)] = BERRY_BUSH;
  }
}

/**
 * Finds what a Villager can walk to from a spot without going further than
 * `radius` from it: a wood across the water is not within reach.
 */
class WalkingReach {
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

  countPlants(plants: PlantCells, x: number, y: number): { trees: number; berryBushes: number } {
    const { grid, radius, side, seen, queue } = this;
    const { size, walkBlocked } = grid;
    const half = (side - 1) / 2;
    const startX = Math.floor(x);
    const startY = Math.floor(y);
    let trees = 0;
    let berryBushes = 0;

    // Flood outwards from the start over cells that can be walked on. Cells are
    // numbered inside a window of `side` x `side` cells centred on the start.
    seen.fill(0);
    let head = 0;
    let tail = 0;
    const visit = (wx: number, wy: number): void => {
      const cx = startX + wx - half;
      const cy = startY + wy - half;
      if (cx < 0 || cy < 0 || cx >= size || cy >= size) return;
      if (Math.hypot(wx - half, wy - half) > radius) return;
      const window = wy * side + wx;
      if (seen[window]) return;
      seen[window] = 1;
      const cell = cy * size + cx;
      if (walkBlocked[cell]) return;
      if (plants.kind[cell] === TREE) trees++;
      else if (plants.kind[cell] === BERRY_BUSH) berryBushes++;
      queue[tail++] = window;
    };
    visit(half, half);
    while (head < tail) {
      const window = queue[head++];
      const wx = window % side;
      const wy = (window - wx) / side;
      visit(wx + 1, wy);
      visit(wx - 1, wy);
      visit(wx, wy + 1);
      visit(wx, wy - 1);
    }
    return { trees, berryBushes };
  }
}
