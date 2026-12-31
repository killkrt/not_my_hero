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
  readonly camp: CampSettings;
  readonly villagers: VillagerSettings;
  readonly needs: NeedSettings;
  readonly movement: MovementSettings;
  readonly trails: TrailSettings;
  readonly buildings: BuildingsSettings;
  readonly construction: ConstructionSettings;
  readonly shortages: ShortageSettings;
  readonly jobs: JobSettings;
  readonly plants: PlantSettings;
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
  /** How many spots are tried for the middle of a wood. When all of them are under water, the map has one wood less. */
  readonly woodSpotsTried: number;
  /** How many spots are tried for each tree and each berry bush. When none of them is free, the map has one less. */
  readonly plantSpotsTried: number;
}

export interface CampSettings {
  /** Wood the Camp holds when the world is created. */
  readonly startingWood: number;
  /** Berries the Camp holds when the world is created. */
  readonly startingBerries: number;
  /** Size of the Camp's footprint along its own axis, in metres. */
  readonly width: number;
  /** Size of the Camp's footprint across its own axis, in metres. */
  readonly depth: number;
  /**
   * The Camp stands in the middle of a clearing wider than itself: within this many metres of its centre the
   * land is dry, nearly level and free of trees and berry bushes.
   */
  readonly clearingRadius: number;
  /** Largest difference in height across the clearing, in metres. */
  readonly maxHeightDifference: number;
  /** How far from the Camp Villagers are expected to walk for Wood and Berries, in metres. */
  readonly reach: number;
  /** Trees the Camp wants within reach. A spot with fewer is a worse spot for the Camp. */
  readonly treesWanted: number;
  /** Berry bushes the Camp wants within reach. A spot with fewer is a worse spot for the Camp. */
  readonly berryBushesWanted: number;
  /**
   * How strongly the Camp prefers the middle of the map. A spot at the edge
   * loses this much, where having every tree or every bush wanted is worth 1.
   */
  readonly middlePull: number;
  /** How many spots are tried when looking for the best place for the Camp. */
  readonly sitesTried: number;
}

export interface VillagerSettings {
  /** Adult Villagers a People starts with, beside its Camp. */
  readonly startingCount: number;
  /** How fast a Villager walks, in metres per second. */
  readonly walkSpeed: number;
  /** A Villager with nothing to do strolls to spots at most this far from the Camp's centre, in metres. */
  readonly strollRadius: number;
  /** Shortest time a strolling Villager stands still at a spot before walking on, in seconds. */
  readonly strollMinPauseSeconds: number;
  /** Longest time a strolling Villager stands still at a spot before walking on, in seconds. */
  readonly strollMaxPauseSeconds: number;
  /** A Villager is beside a Building when it is at most this far outside the circle around its footprint, in metres, and beside a tree when it is at most this far from it. */
  readonly besideDistance: number;
  /** How many spots a Villager tries when it looks for a free one to walk to. When none is, it tries again at the next step. */
  readonly spotsTried: number;
}

/** The Needs of a Villager. Each has a level from 0 (no Need at all) to 1 (as strong as it gets). */
export interface NeedSettings {
  /** Each Villager starts with Needs at a random level up to this one, so that they do not all act at once. */
  readonly startingLevelMax: number;
  /** How fast hunger rises, per second. */
  readonly hungerPerSecond: number;
  /** A Villager goes to eat when its hunger is at least this. */
  readonly hungryAt: number;
  /** How much one unit of Berries lowers hunger. */
  readonly hungerPerBerry: number;
  /** A starving Villager does everything at its normal speed times this. */
  readonly starvingSpeedFactor: number;
  /** How fast tiredness rises while awake, per second. */
  readonly tirednessPerSecond: number;
  /** How many times as fast it rises while working: doing a Job, carrying or building, the walk included. */
  readonly workingTirednessFactor: number;
  /** A Villager goes to rest, also by day, when its tiredness is at least this. */
  readonly tiredAt: number;
  /** A Villager that went to rest by day gets up when its tiredness is down to this. */
  readonly restedAt: number;
  /** How fast tiredness falls while resting at the Camp, per second. */
  readonly restAtCampPerSecond: number;
  /** How fast tiredness falls while resting at Home, per second. */
  readonly restAtHomePerSecond: number;
  /** How much the night adds to the urge to rest. Above 1, rest comes before any other Need. */
  readonly nightRestUrge: number;
}

/** How Villagers find their way on the hidden grid. */
export interface MovementSettings {
  /**
   * How much a slope raises the cost of walking over it. A step costs its
   * length times (1 + slopeCost x slope squared), where the slope is the
   * climb or drop per metre: at 25, a slope of 20% doubles the cost.
   */
  readonly slopeCost: number;
  /**
   * A search for a route gives up after exploring this many cells. By default
   * that is the whole map: places that cannot be reached are known without
   * searching, and giving up on one that can be would leave a Villager stranded.
   */
  readonly maxSearchedCells: number;
  /**
   * Once the searches of one step have explored this many cells together, the
   * Villagers who still need a route wait for the next step. It keeps a step
   * short when everybody sets off at once, as at nightfall.
   */
  readonly searchedCellsPerStep: number;
}

/** How the ground wears where Villagers walk, and what a Trail does for them. */
export interface TrailSettings {
  /** Wear a cell gets from one metre walked on it: about what one Villager leaves by crossing it once. */
  readonly wearPerMetre: number;
  /** Wear every cell loses in one second of game time, until none is left. */
  readonly wearLostPerSecond: number;
  /** A cell with at least this much wear is a Trail. */
  readonly threshold: number;
  /** A cell never gets more worn than this, so even the busiest Trail fades in a known time. */
  readonly maxWear: number;
  /** How many times as fast as on other ground a Villager walks on a Trail. */
  readonly speedFactor: number;
}

/** What each Building type that Villagers build is like. */
export interface BuildingsSettings {
  readonly home: BuildingSettings;
  readonly woodcuttersHut: HutSettings;
  readonly gatherersHut: HutSettings;
}

export interface BuildingSettings {
  /** Size of the footprint along the Building's own axis, in metres. */
  readonly width: number;
  /** Size of the footprint across the Building's own axis, in metres. */
  readonly depth: number;
  /** Units of Wood it takes to build. */
  readonly woodCost: number;
  /** How long building it takes one Villager, once all the Wood is there, in seconds. */
  readonly workSeconds: number;
  /** How many Villagers can live there. 0 for a Building that is not a Home. */
  readonly room: number;
  /** How many Villagers can have their Job there, when they are needed. 0 for a Building that is not a hut. */
  readonly jobPlaces: number;
  /** How much this Building type cares about each quality of a spot. */
  readonly site: SitePreferences;
}

/** A hut: a Building where Villagers have a Job, gathering a Resource around it. */
export interface HutSettings extends BuildingSettings {
  /** Its workers gather at most this far from its centre, in metres. */
  readonly workRadius: number;
  /** No hut is started where its workers could walk to fewer plants than this within the work radius. */
  readonly plantsNeeded: number;
  /** With this many plants to gather from right beside it, a spot has all that the hut could want. */
  readonly plantsWanted: number;
  /** How long a worker takes to gather one unit once it is there, such as felling a tree or picking a unit of Berries, in seconds. */
  readonly gatherSeconds: number;
}

/**
 * How much each quality of a spot counts when Villagers choose where to build.
 * Every quality goes from 0 to 1 and is multiplied by its weight here; the spot
 * with the highest sum wins. A weight of 0 means the quality does not matter.
 */
export interface SitePreferences {
  /** Flat ground under the Building. */
  readonly level: number;
  readonly nearCamp: number;
  /** A Trail beside the Building, but not under it. */
  readonly nearTrails: number;
  /** Open ground between the Building and the others. */
  readonly apart: number;
  /** Many plants to gather from within the work radius, and close by: trees for a woodcutter's hut, berry bushes for a gatherer's. */
  readonly nearHarvest: number;
}

/** How trees and berry bushes recover from what the Villagers take. */
export interface PlantSettings {
  /** How long after it was felled a tree is back, in seconds. */
  readonly treeRegrowSeconds: number;
  /** Units of Berries on a full bush. */
  readonly berriesPerBush: number;
  /** How long after its last Berries were picked a bush is full again, in seconds. */
  readonly bushRefillSeconds: number;
}

/** How Villagers choose their work, in a hut or as a Laborer, and do their Jobs. */
export interface JobSettings {
  /** How urgent it is for a Villager to do its Job. Below the levels at which it is hungry or tired. */
  readonly workUrge: number;
  /** How many Days a Villager stays at least with the work it has taken up. Being a Laborer is work too. */
  readonly daysInSameWork: number;
  /**
   * A worker leaves its hut for another hut type that is needed more by at least this, or to carry and build when at
   * least this share of the Laborers it takes is missing. Needs go from 0, nothing is missing, to 1, everything is.
   */
  readonly worthChanging: number;
  /** The People wants one Laborer for every this many units that wait to be carried, and one for each Building Site ready to be built. */
  readonly unitsPerLaborer: number;
}

/** When the People is short of something. A shortage makes the Villagers start a hut that answers it. */
export interface ShortageSettings {
  /** The People is short of Wood when the Camp holds less than this, not counting what the Building Sites still need. */
  readonly woodWanted: number;
  /** The People is short of food when the Camp holds fewer units of Berries than this for each Villager. */
  readonly berriesWantedPerVillager: number;
}

/** How Villagers choose spots for Buildings, whatever the Building type. */
export interface ConstructionSettings {
  /**
   * Shortest time between one start of a Home and the next, also when no spot was found, in seconds. The same holds
   * between one start of a hut and the next, on its own count.
   */
  readonly secondsBetweenStarts: number;
  /**
   * Once a hut is finished, no other hut of the same type is started for this many Days: they show whether the shortage
   * lasts.
   */
  readonly daysBetweenHuts: number;
  /** How many spots of a Zone are tried when looking for the best one. */
  readonly spotsTried: number;
  /** Largest difference in height under a Building, in metres. On steeper ground nothing is built. */
  readonly maxHeightDifference: number;
  /**
   * A Building is turned along the slope. On ground with less than about this slope, as the climb or drop per metre, it
   * is turned any way instead. More than 0.
   */
  readonly levelSlope: number;
  /**
   * Ground kept free of water and of other Buildings all around a Building, in
   * metres. At 1.5 or more Villagers can always walk all the way around it, so
   * no Building ever cuts a place off.
   */
  readonly clearance: number;
  /** A Building with this much open ground around it, in metres, is as far apart from the others as it cares to be. */
  readonly roomyGap: number;
  /** At this distance from the Camp, in metres, closeness to it counts half as much as right beside it. */
  readonly halfwayDistance: number;
  /** A Trail further away than this, in metres, does not count as near. */
  readonly trailReach: number;
  /**
   * How urgent it is to fetch something that has to be carried, from the Camp or
   * from a hut, and to deliver it once it is in hand. Like all work these are below the levels at which a Villager
   * is hungry or tired, so that it eats and rests first.
   */
  readonly haulUrge: number;
  readonly deliverUrge: number;
  /** How urgent it is to build at a Building Site that has all its Wood. */
  readonly buildUrge: number;
  /** How many Villagers can build at the same Building Site at once. */
  readonly buildersPerSite: number;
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
    woodSpotsTried: 64,
    plantSpotsTried: 8,
  },
  clock: {
    dayLengthSeconds: 240,
    nightLengthSeconds: 80,
  },
  camp: {
    startingWood: 40,
    startingBerries: 40,
    width: 8,
    depth: 6,
    clearingRadius: 12,
    maxHeightDifference: 2,
    reach: 120,
    treesWanted: 60,
    berryBushesWanted: 8,
    middlePull: 0.5,
    sitesTried: 400,
  },
  villagers: {
    startingCount: 10,
    walkSpeed: 1.8,
    strollRadius: 20,
    strollMinPauseSeconds: 2,
    strollMaxPauseSeconds: 8,
    besideDistance: 2,
    spotsTried: 200,
  },
  needs: {
    startingLevelMax: 0.2,
    // From just fed to starving in three Days: a unit of Berries lasts one and a half.
    hungerPerSecond: 1 / 720,
    hungryAt: 0.5,
    hungerPerBerry: 0.5,
    starvingSpeedFactor: 0.5,
    tirednessPerSecond: 1 / 400,
    workingTirednessFactor: 1.5,
    tiredAt: 0.7,
    restedAt: 0.1,
    restAtCampPerSecond: 1 / 120,
    restAtHomePerSecond: 1 / 60,
    nightRestUrge: 1.5,
  },
  movement: {
    slopeCost: 25,
    maxSearchedCells: 1024 * 1024,
    searchedCellsPerStep: 40_000,
  },
  // With a Day of 240 s, a cell loses 3 wear a Day: one crossed more than 3
  // times a Day ends up a Trail. A Trail worn to the full and then left alone
  // stops being one after 2 Days, and is gone after 4.
  trails: {
    wearPerMetre: 1,
    wearLostPerSecond: 0.0125,
    threshold: 6,
    maxWear: 12,
    speedFactor: 1.4,
  },
  buildings: {
    home: {
      width: 6,
      depth: 5,
      woodCost: 10,
      workSeconds: 90,
      room: 4,
      jobPlaces: 0,
      site: { level: 1, nearCamp: 1, nearTrails: 0.4, apart: 0.6, nearHarvest: 0 },
    },
    woodcuttersHut: {
      width: 5,
      depth: 4,
      woodCost: 8,
      workSeconds: 60,
      room: 0,
      jobPlaces: 2,
      workRadius: 30,
      gatherSeconds: 12,
      plantsNeeded: 12,
      plantsWanted: 15,
      site: { level: 0.5, nearCamp: 2, nearTrails: 0.4, apart: 0.4, nearHarvest: 2 },
    },
    // Closeness to the Camp counts a lot for both huts: Laborers carry one unit at a time, and that limits the village.
    // Bushes are far sparser than trees: about one within 30 m, against dozens. A People without Wood only ever gets the
    // free first hut, and with bushes far from the Camp it takes four gatherers to feed ten Villagers.
    gatherersHut: {
      width: 5,
      depth: 5,
      woodCost: 8,
      workSeconds: 60,
      room: 0,
      jobPlaces: 4,
      workRadius: 50,
      gatherSeconds: 6,
      plantsNeeded: 3,
      plantsWanted: 2,
      site: { level: 0.5, nearCamp: 4, nearTrails: 0.4, apart: 0.4, nearHarvest: 3 },
    },
  },
  construction: {
    secondsBetweenStarts: 2,
    daysBetweenHuts: 1,
    spotsTried: 200,
    maxHeightDifference: 2.5,
    levelSlope: 0.05,
    clearance: 2,
    roomyGap: 6,
    halfwayDistance: 40,
    trailReach: 10,
    haulUrge: 0.3,
    deliverUrge: 0.4,
    buildUrge: 0.35,
    buildersPerSite: 3,
  },
  shortages: {
    woodWanted: 20,
    berriesWantedPerVillager: 3,
  },
  jobs: {
    workUrge: 0.3,
    daysInSameWork: 1,
    worthChanging: 0.5,
    // About what one Laborer carries in a Day over 60 m.
    unitsPerLaborer: 3,
  },
  plants: {
    // Four Days.
    treeRegrowSeconds: 960,
    berriesPerBush: 12,
    // Two Days.
    bushRefillSeconds: 480,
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
