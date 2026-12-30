import { pickDirection, rotationOf, stampFootprint } from './grid';
import type { Grid } from './grid';
import type { Random } from './random';
import { WalkingReach } from './reach';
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
    woodCost: 0,
    progress: 1,
    room: 0,
    jobPlaces: 0,
  };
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

    const found = countPlants(reach, plants, x, y);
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

/** Count the trees and berry bushes within reach of a spot. */
function countPlants(reach: WalkingReach, plants: PlantCells, x: number, y: number): { trees: number; berryBushes: number } {
  let trees = 0;
  let berryBushes = 0;
  reach.forEachCell(x, y, (cell) => {
    if (plants.kind[cell] === TREE) trees++;
    else if (plants.kind[cell] === BERRY_BUSH) berryBushes++;
  });
  return { trees, berryBushes };
}
