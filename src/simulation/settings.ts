/**
 * Every tuning number of the Simulation. A world gets its settings when it is
 * created and never reads a tuning number from anywhere else.
 *
 * Each area of the game has its own group, so that new groups can be added
 * side by side.
 */
export interface Settings {
  /** Game time covered by one fixed step, in seconds. */
  readonly stepSeconds: number;
  readonly map: MapSettings;
  readonly clock: ClockSettings;
}

export interface ClockSettings {
  /** Length of a Day, night included, in seconds of game time. */
  readonly dayLengthSeconds: number;
  /** Length of the night that ends each Day, in seconds of game time. */
  readonly nightLengthSeconds: number;
}

export interface MapSettings {
  /** Cells per side of the square map. Cells are 1 m wide. */
  readonly size: number;
  /** Fixed water level, in metres. Land below it is under water. */
  readonly waterLevel: number;
  /** Average height of the land, in metres. */
  readonly meanHeight: number;
  /** How far the highest hills and the deepest hollows are from the average, in metres. */
  readonly hillHeight: number;
  /** Width of the largest hills, in metres. */
  readonly hillWidth: number;
  /** Layers of detail in the height field; each is half as wide as the one before. */
  readonly detailLayers: number;
  /** A tree or a berry bush only stands on land at least this high above the water, in metres. */
  readonly shoreMargin: number;
  /** Woods per square kilometre of map. */
  readonly woodsPerSquareKm: number;
  /** Trees in a wood of average size. A wood has fewer if it has no room for them all. */
  readonly treesPerWood: number;
  /** Radius of a wood of average size, in metres. */
  readonly woodRadius: number;
  /** How much woods differ in size: 0.4 makes each wood up to 40% narrower or wider than average. */
  readonly woodSizeSpread: number;
  /** How far from round a wood can be: 0.8 makes it up to 80% longer than it is wide. */
  readonly woodStretch: number;
  /** Berry bushes per square kilometre of map. */
  readonly berryBushesPerSquareKm: number;
}

export const defaultSettings: Settings = {
  stepSeconds: 0.1,
  map: {
    size: 1024,
    waterLevel: 0,
    meanHeight: 6,
    hillHeight: 30,
    hillWidth: 240,
    detailLayers: 5,
    shoreMargin: 0.5,
    woodsPerSquareKm: 24,
    treesPerWood: 160,
    woodRadius: 50,
    woodSizeSpread: 0.4,
    woodStretch: 0.8,
    berryBushesPerSquareKm: 400,
  },
  clock: {
    dayLengthSeconds: 240,
    nightLengthSeconds: 80,
  },
};

/** The same shape as `T`, with every value optional at every depth. */
export type DeepPartial<T> = {
  readonly [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

/** Fill in the defaults for every setting that `overrides` leaves out. */
export function resolveSettings(overrides: DeepPartial<Settings> = {}): Settings {
  return merge(defaultSettings, overrides);
}

function merge<T extends object>(defaults: T, overrides: DeepPartial<T>): T {
  const result = { ...defaults } as Record<string, unknown>;
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) continue;
    const base = result[key];
    result[key] = isGroup(base) && isGroup(value) ? merge(base, value) : value;
  }
  return result as T;
}

function isGroup(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}
