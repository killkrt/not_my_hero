import type { Plant } from './harvest';
import { layeredNoise } from './noise';
import type { Random } from './random';
import type { MapSettings } from './settings';
import type { Tree } from './state';

export interface GeneratedMap {
  readonly heights: Float32Array;
  readonly trees: Tree[];
  /** Where the berry bushes stand. */
  readonly berryBushes: Plant[];
}

/** How many times a tree or a berry bush looks for a free spot before giving up. */
const PLACEMENT_ATTEMPTS = 8;

/** Generate the map of a new world. Everything random comes from `random`. */
export function generateMap(settings: MapSettings, random: Random): GeneratedMap {
  const heights = generateHeights(settings, random.nextUint32());
  const plants = new PlantPlacer(settings, heights);
  const trees = growWoods(settings, plants, random);
  const berryBushes = scatterBerryBushes(settings, plants, random);
  return { heights, trees, berryBushes };
}

function generateHeights(settings: MapSettings, noiseSeed: number): Float32Array {
  const { size, meanHeight, hillHeight, hillWidth, detailLayers } = settings;
  const heights = new Float32Array(size * size);
  for (let cy = 0; cy < size; cy++) {
    for (let cx = 0; cx < size; cx++) {
      const noise = layeredNoise((cx + 0.5) / hillWidth, (cy + 0.5) / hillWidth, noiseSeed, detailLayers);
      heights[cy * size + cx] = meanHeight + hillHeight * noise;
    }
  }
  return heights;
}

/**
 * Decides where a tree or a berry bush may stand: inside the map, on dry land
 * clear of the shore, and never in a cell next to another plant.
 */
class PlantPlacer {
  private readonly size: number;
  private readonly lowestHeight: number;
  private readonly taken: Uint8Array;

  constructor(
    settings: MapSettings,
    private readonly heights: Float32Array,
  ) {
    this.size = settings.size;
    this.lowestHeight = settings.waterLevel + settings.shoreMargin;
    this.taken = new Uint8Array(this.size * this.size);
  }

  isDry(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return false;
    return this.heights[Math.floor(y) * this.size + Math.floor(x)] >= this.lowestHeight;
  }

  /** Take the spot if a plant may stand there. */
  tryPlace(x: number, y: number): boolean {
    if (!this.isDry(x, y)) return false;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let ny = Math.max(0, cy - 1); ny <= Math.min(this.size - 1, cy + 1); ny++) {
      for (let nx = Math.max(0, cx - 1); nx <= Math.min(this.size - 1, cx + 1); nx++) {
        if (this.taken[ny * this.size + nx]) return false;
      }
    }
    this.taken[cy * this.size + cx] = 1;
    return true;
  }
}

function growWoods(settings: MapSettings, plants: PlantPlacer, random: Random): Tree[] {
  const { size, woodsPerSquareKm, treesPerWood, woodRadius, woodSizeSpread, woodStretch } = settings;
  const woods = Math.ceil((woodsPerSquareKm * size * size) / 1_000_000);
  const trees: Tree[] = [];
  for (let wood = 0; wood < woods; wood++) {
    const centre = pickDrySpot(size, plants, random);
    if (!centre) continue;

    // Each wood has its own size, and is stretched in its own direction, so woods are not all round.
    const relativeSize = 1 + woodSizeSpread * (random.next() * 2 - 1);
    const stretch = pickInDisc(random);
    const stretchLength = Math.hypot(stretch.x, stretch.y);
    const axisX = stretchLength > 0 ? stretch.x / stretchLength : 1;
    const axisY = stretchLength > 0 ? stretch.y / stretchLength : 0;
    const stretchAmount = stretchLength * woodStretch;
    const treeCount = Math.round(treesPerWood * relativeSize * relativeSize * (1 + stretchAmount));

    for (let tree = 0; tree < treeCount; tree++) {
      for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt++) {
        const spot = pickInDisc(random);
        // Pull the spot towards the centre, so the wood is thick in the middle and thin at the rim.
        const pull = Math.sqrt(random.next()) * woodRadius * relativeSize;
        const along = (spot.x * axisX + spot.y * axisY) * stretchAmount;
        const x = centre.x + (spot.x + along * axisX) * pull;
        const y = centre.y + (spot.y + along * axisY) * pull;
        if (plants.tryPlace(x, y)) {
          trees.push({ id: trees.length, x, y });
          break;
        }
      }
    }
  }
  return trees;
}

function scatterBerryBushes(settings: MapSettings, plants: PlantPlacer, random: Random): Plant[] {
  const { size, berryBushesPerSquareKm } = settings;
  const count = Math.ceil((berryBushesPerSquareKm * size * size) / 1_000_000);
  const berryBushes: Plant[] = [];
  for (let bush = 0; bush < count; bush++) {
    for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt++) {
      const x = random.next() * size;
      const y = random.next() * size;
      if (plants.tryPlace(x, y)) {
        berryBushes.push({ id: berryBushes.length, x, y });
        break;
      }
    }
  }
  return berryBushes;
}

function pickDrySpot(size: number, plants: PlantPlacer, random: Random): { x: number; y: number } | null {
  for (let attempt = 0; attempt < 64; attempt++) {
    const x = random.next() * size;
    const y = random.next() * size;
    if (plants.isDry(x, y)) return { x, y };
  }
  return null;
}

/** A point spread evenly over the disc of radius 1. No trigonometry, so it is the same on every machine. */
function pickInDisc(random: Random): { x: number; y: number } {
  for (;;) {
    const x = random.next() * 2 - 1;
    const y = random.next() * 2 - 1;
    if (x * x + y * y <= 1) return { x, y };
  }
}
