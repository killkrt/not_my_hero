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
  /**
   * The trees standing now. Felling removes a tree, and it comes back when it has grown again. The list is never
   * changed but replaced by another one, so a different list means that the trees have changed.
   */
  readonly trees: readonly Tree[];
  /**
   * Every berry bush, also the empty ones. The bushes themselves never change place, but the list is replaced by
   * another one each time the Berries on one of them change.
   */
  readonly berryBushes: readonly BerryBush[];
  /**
   * Hidden-grid field, one number per cell as in `terrain.heights`: 1 where no
   * Villager can walk (water and Building footprints), 0 elsewhere.
   */
  readonly walkBlocked: ArrayLike<number>;
  /** Hidden-grid field: 1 where no Building can stand (water and Building footprints), 0 elsewhere. */
  readonly buildBlocked: ArrayLike<number>;
  /** Every Building in the world. The Camp is one of them. */
  readonly buildings: readonly Building[];
  readonly villagers: readonly Villager[];
  /** Hidden-grid field: which Zone Type, if any, each cell has. */
  readonly zones: ZoneField;
  readonly trails: Trails;
}

/**
 * Where Villagers have walked, as a hidden-grid field. A Trail has no identity
 * of its own: it is simply the cells worn enough to count as one.
 */
export interface Trails {
  /**
   * How worn each cell is, one number per cell as in `terrain.heights`: 0
   * where nobody walked lately, `maxWear` at most.
   */
  readonly wear: ArrayLike<number>;
  /** A cell with at least this much wear is a Trail. */
  readonly threshold: number;
  readonly maxWear: number;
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

/** A place on the ground, in metres: see `WorldState`. */
export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface Terrain {
  /** Cells per side of the square map. Cells are 1 m wide. */
  readonly size: number;
  /** Height in metres at each cell centre, row by row: `heights[cy * size + cx]`. */
  readonly heights: ArrayLike<number>;
  /** Fixed level in metres. A cell lower than this is water. */
  readonly waterLevel: number;
}

export interface Tree extends Position {
  readonly id: number;
}

export interface BerryBush extends Position {
  readonly id: number;
  /** Units of Berries on it now. At 0 the bush is empty. */
  readonly berries: number;
}

/** What a Building is. More types come with later work. */
export type BuildingType = 'camp' | 'home' | 'woodcuttersHut' | 'gatherersHut';

/**
 * A Building, or a Building Site: a Building that is not finished yet
 * (`progress` below 1). A Building Site first waits for all the Wood it costs,
 * which it holds in `resources`; then the Villagers build it, and `progress`
 * rises. The Wood is used up when the Building is finished.
 *
 * Its position is the centre of its footprint.
 */
export interface Building extends Position {
  readonly id: number;
  readonly type: BuildingType;
  /**
   * The footprint is a rectangle of `width` by `depth` metres around the
   * centre, turned by `rotation` radians: at 0 the width runs east (+x), at a
   * quarter turn it runs south (+y).
   */
  readonly rotation: number;
  readonly width: number;
  readonly depth: number;
  /** Units of each Resource the Building holds. */
  readonly resources: ResourceCounts;
  /** Units of Wood it takes to build. The first hut of each type takes less, down to none, when the Camp has not enough. */
  readonly woodCost: number;
  /** How much of the building work is done, from 0 to 1. At 1, and only then, the Building is finished. */
  readonly progress: number;
  /** How many Villagers can live there. 0 for a Building that is not a Home. */
  readonly room: number;
  /** How many Villagers can have their Job there. 0 for a Building that is not a hut. */
  readonly jobPlaces: number;
}

/** A kind of Resource. More kinds come with later work. */
export type Resource = 'wood' | 'berries';

export type ResourceCounts = { readonly [R in Resource]: number };

/**
 * What a Villager is doing, the walk there included. An idle Villager has
 * nothing to do and strolls around the Camp. `work` is doing its Job, with what
 * it gathers carried to the hut. More activities come with later work.
 */
export type VillagerActivity = 'idle' | 'eat' | 'rest' | 'work' | 'haul' | 'build';

/** A member of the People. There are no children yet, so every Villager is an adult. */
export interface Villager extends Position {
  readonly id: number;
  readonly activity: VillagerActivity;
  /** The Need for food, from 0 (just fed) to 1 (starving). */
  readonly hunger: number;
  /** Whether hunger is at its highest. A starving Villager is slow, but keeps going and does not die. */
  readonly starving: boolean;
  /** The Need for rest, from 0 (rested) to 1 (exhausted). */
  readonly tiredness: number;
  /** The id of the Home the Villager lives in, or null when it has none. */
  readonly home: number | null;
  /**
   * The id of the hut the Villager has its Job in, or null when it has none: it is a Laborer then. The type of
   * the hut says what the Job is. It changes as the needs of the People do.
   */
  readonly job: number | null;
  /** What the Villager has in its hands: one unit of a Resource, or null when they are empty. */
  readonly carrying: Resource | null;
  /**
   * The Resource the Villager is gathering at this moment, or null: it stands beside the plant with its hands at work.
   * On the way there, or while it waits to find the way, it is not gathering yet.
   */
  readonly gathering: Resource | null;
  /** Whether the Villager is putting work into a Building Site at this moment. */
  readonly isBuilding: boolean;
}
