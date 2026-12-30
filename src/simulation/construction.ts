import { rotationOf, stampFootprint } from './grid';
import type { Footprint, Grid } from './grid';
import type { BuildingsSettings } from './settings';
import type { Harvest } from './harvest';
import type { Gathering, SiteChooser } from './siteChoice';
import type { Building, BuildingType, ResourceCounts } from './state';
import type { ZoneType } from './zones';

/** A Building as the Simulation itself sees it: the same facts, but writable. */
export type MutableBuilding = { -readonly [K in keyof Building]: Building[K] };

/** The Building types that Villagers build. The Camp is there from the start. */
export type BuildableType = Exclude<BuildingType, 'camp'>;

/** The Building types that offer Jobs, each of them the answer to one shortage. */
export type HutType = Exclude<BuildableType, 'home'>;

/** The Zone Type each Building type needs under it. */
const zoneTypeFor: Readonly<Record<BuildableType, ZoneType>> = {
  home: 'housing',
  woodcuttersHut: 'foraging',
  gatherersHut: 'foraging',
};

/** Everything the People has started to build and not finished yet, and the rules to get there. */
export class Construction {
  /** The Building Sites, the oldest first. */
  readonly sites: MutableBuilding[] = [];

  constructor(
    private readonly types: BuildingsSettings,
    private readonly grid: Grid,
    private readonly siteChooser: SiteChooser,
    /** What each hut type gathers. */
    private readonly harvests: Readonly<Record<HutType, Harvest>>,
    /** Every Building of the world: a new Building Site joins them. */
    private readonly buildings: Building[],
    /** Called with each Building at the moment it is finished. */
    private readonly onFinished: (building: Building) => void,
    /** Called with the ground a new Building Site takes, once it can no longer be walked on. */
    private readonly onGroundTaken: (footprint: Footprint) => void,
  ) {}

  /** Start a Building at the best spot of a matching Zone. Returns null when there is no spot for it. */
  start(type: BuildableType): Building | null {
    const settings = this.types[type];
    const footprint = this.siteChooser.choose(settings, zoneTypeFor[type], this.gatheringOf(type));
    if (!footprint) return null;
    const site: MutableBuilding = {
      id: this.buildings.length,
      type,
      ...placeOf(footprint),
      resources: emptyStock(),
      woodCost: settings.woodCost,
      progress: 0,
      room: settings.room,
      jobPlaces: settings.jobPlaces,
    };
    stampFootprint(this.grid, footprint);
    this.onGroundTaken(footprint);
    this.buildings.push(site);
    this.sites.push(site);
    return site;
  }

  /** Whether a finished Building of this type stands. */
  hasFinished(type: BuildableType): boolean {
    return this.buildings.some((building) => building.type === type && building.progress === 1);
  }

  /** The Wood that a Building of this type still needs: what its Building Site waits for, or all it costs when there is none. */
  woodNeededFor(type: BuildableType): number {
    const site = this.sites.find((other) => other.type === type);
    return site ? Math.max(site.woodCost - site.resources.wood, 0) : this.types[type].woodCost;
  }

  /** What the workers of a Building will gather around it, or null when it has none. */
  private gatheringOf(type: BuildableType): Gathering | null {
    if (type === 'home') return null;
    const { workRadius, plantsNeeded, plantsWanted } = this.types[type];
    return { harvest: this.harvests[type], workRadius, plantsNeeded, plantsWanted };
  }

  /** Put some work into a Building Site that has all its Wood: what one Villager does in `seconds` at normal pace. */
  work(site: MutableBuilding, seconds: number): void {
    if (site.progress >= 1) return;
    const { workSeconds } = this.types[site.type as BuildableType];
    const progress = workSeconds > 0 ? site.progress + seconds / workSeconds : 1;
    // Many small steps never add up to exactly 1: what is left of the last one is not worth another.
    site.progress = progress > 1 - 1e-6 ? 1 : progress;
    if (site.progress === 1) this.finish(site);
  }

  private finish(site: MutableBuilding): void {
    site.resources = emptyStock();
    this.sites.splice(this.sites.indexOf(site), 1);
    this.onFinished(site);
  }
}

function placeOf({ x, y, width, depth, axisX, axisY }: Footprint) {
  return { x, y, rotation: rotationOf(axisX, axisY), width, depth };
}

function emptyStock(): ResourceCounts {
  return { wood: 0, berries: 0 };
}
