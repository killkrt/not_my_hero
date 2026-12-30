import type { Activity, Exertion } from './activities';
import type { Construction } from './construction';
import type { ConstructionSettings } from './settings';
import type { Building, Resource } from './state';
import { putResource, takeResource } from './stock';
import type { Errand, MutableVillager, Walker } from './villagers';

/** One unit of a Resource to fetch from one Building and bring to another. */
interface Trip {
  readonly resource: Resource;
  readonly from: Building;
  readonly to: Building;
}

/**
 * Carrying Resources by hand, one unit at a time: Wood from the Camp to the
 * Building Sites that still need some, the oldest site first.
 *
 * A Villager claims its trip before it sets off, so that no two of them go for
 * the same unit of Wood or bring a site more than it needs. When something more
 * urgent comes up, a Villager with empty hands gives its trip up for others to
 * take; one that already carries something keeps it, and delivers it later.
 */
export class Haul implements Activity {
  readonly name = 'haul';
  /** The trip each Villager has claimed, by Villager id. */
  private readonly trips = new Map<number, Trip>();
  /** Units that Villagers are on their way to take from a Building. */
  private readonly toBeTaken = new Map<Building, number>();
  /** Units that Villagers will bring to a Building, those not yet taken included. */
  private readonly toBeBrought = new Map<Building, number>();

  constructor(
    private readonly settings: ConstructionSettings,
    private readonly construction: Construction,
    private readonly camp: Building,
    private readonly walker: Walker,
  ) {}

  urgency(villager: MutableVillager): number {
    if (villager.carrying) return this.settings.deliverUrge;
    return this.trips.has(villager.id) || this.findTrip() ? this.settings.haulUrge : 0;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    const trip = this.trips.get(villager.id) ?? this.claim(villager);
    if (!trip) return 'awake';
    if (!villager.carrying) {
      if (this.walker.goBeside(villager, errand, trip.from) && takeResource(trip.from, trip.resource)) {
        villager.carrying = trip.resource;
        add(this.toBeTaken, trip.from, -1);
      }
    } else if (this.walker.goBeside(villager, errand, trip.to)) {
      putResource(trip.to, trip.resource);
      villager.carrying = null;
      add(this.toBeBrought, trip.to, -1);
      this.trips.delete(villager.id);
    }
    return 'awake';
  }

  interrupted(villager: MutableVillager): void {
    const trip = this.trips.get(villager.id);
    if (!trip || villager.carrying) return;
    add(this.toBeTaken, trip.from, -1);
    add(this.toBeBrought, trip.to, -1);
    this.trips.delete(villager.id);
  }

  private claim(villager: MutableVillager): Trip | null {
    const trip = this.findTrip();
    if (!trip) return null;
    add(this.toBeTaken, trip.from, 1);
    add(this.toBeBrought, trip.to, 1);
    this.trips.set(villager.id, trip);
    return trip;
  }

  /** The most useful trip nobody has claimed yet, or null when there is nothing to carry. */
  private findTrip(): Trip | null {
    const { camp } = this;
    if (camp.resources.wood - (this.toBeTaken.get(camp) ?? 0) < 1) return null;
    for (const site of this.construction.sites) {
      if (site.resources.wood + (this.toBeBrought.get(site) ?? 0) < site.woodCost) {
        return { resource: 'wood', from: camp, to: site };
      }
    }
    return null;
  }
}

function add(units: Map<Building, number>, building: Building, change: number): void {
  units.set(building, (units.get(building) ?? 0) + change);
}
