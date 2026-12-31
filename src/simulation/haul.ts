import type { Activity, Exertion } from './activities';
import type { HutType } from './construction';
import type { ConstructionSettings } from './settings';
import type { Shortages } from './shortages';
import type { Building, Resource } from './state';
import { putResource, takeResource } from './stock';
import type { Errand, MutableVillager, Walker } from './villagers';

/** What huts gather. */
const hutResources: readonly Resource[] = ['wood', 'berries'];

/** One unit of a Resource to fetch from one Building and bring to another. */
interface Trip {
  readonly resource: Resource;
  readonly from: Building;
  to: Building;
  /** Whether the Villager has the unit in its hands already. */
  isTaken: boolean;
}

/**
 * Laborers carry Resources by hand, one unit at a time: Wood from the Camp to the
 * Building Sites that still need some, the most pressing site first, and what the huts
 * have gathered to the Camp, what the People is shortest of first.
 *
 * A Villager claims its trip before it sets off, so that no two of them go for
 * the same unit of Wood or bring a site more than it needs. When something more
 * urgent comes up, a Villager with empty hands gives its trip up for others to
 * take; one that already carries something keeps it, and delivers it later.
 * Which site a unit of Wood is for is settled only when it leaves the Camp.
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
    private readonly shortages: Shortages,
    private readonly camp: Building,
    /** The finished huts. */
    private readonly huts: readonly Building[],
    private readonly walker: Walker,
  ) {}

  urgency(villager: MutableVillager): number {
    const trip = this.trips.get(villager.id);
    // What is in hand gets delivered, even by a Laborer that has found a Job on the way.
    if (trip?.isTaken) return this.settings.deliverUrge;
    if (villager.job !== null) return 0;
    return trip || this.findTrip() ? this.settings.haulUrge : 0;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    const trip = this.trips.get(villager.id) ?? this.claim(villager);
    if (!trip) return 'awake';
    if (!trip.isTaken) {
      if (!this.walker.goBeside(villager, errand, trip.from)) return 'working';
      if (trip.from === this.camp && !this.reconsider(trip)) {
        // Nobody needs the Wood any more.
        this.interrupted(villager);
        return 'working';
      }
      if (takeResource(trip.from, trip.resource)) {
        villager.carrying = trip.resource;
        trip.isTaken = true;
        add(this.toBeTaken, trip.from, -1);
      }
      return 'working';
    }
    if (trip.from === this.camp && !needsWood(trip.to)) this.redirect(trip, this.findSite() ?? this.camp);
    if (this.walker.goBeside(villager, errand, trip.to)) {
      putResource(trip.to, trip.resource);
      villager.carrying = null;
      add(this.toBeBrought, trip.to, -1);
      this.trips.delete(villager.id);
    }
    return 'working';
  }

  interrupted(villager: MutableVillager): void {
    const trip = this.trips.get(villager.id);
    if (!trip || trip.isTaken) return;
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

  /**
   * Another site may have come to need the Wood more since the trip was claimed, and the one it was for may need none:
   * the first woodcutter's hut becomes free when Wood is lacking. Returns false when no site needs the Wood.
   */
  private reconsider(trip: Trip): boolean {
    add(this.toBeBrought, trip.to, -1);
    const site = this.findSite();
    add(this.toBeBrought, trip.to, 1);
    if (site) this.redirect(trip, site);
    return site !== null;
  }

  private redirect(trip: Trip, to: Building): void {
    add(this.toBeBrought, trip.to, -1);
    trip.to = to;
    add(this.toBeBrought, to, 1);
  }

  /** The most useful trip nobody has claimed yet, or null when there is nothing to carry. */
  private findTrip(): Trip | null {
    return this.findTripToSite() ?? this.findTripFromHut();
  }

  private findTripToSite(): Trip | null {
    if (this.unclaimedAt(this.camp, 'wood') < 1) return null;
    const site = this.findSite();
    return site && { resource: 'wood', from: this.camp, to: site, isTaken: false };
  }

  /** The site that needs a unit of Wood most, those already on their way counted as there. */
  private findSite(): Building | null {
    return this.shortages.mostPressingSite(
      (site) => site.resources.wood + (this.toBeBrought.get(site) ?? 0) < site.woodCost,
    );
  }

  /** From the hut whose Resource the People is shortest of, and from the one where most is waiting among equals. */
  private findTripFromHut(): Trip | null {
    let best: Trip | null = null;
    let highestUrgency = 0;
    let mostWaiting = 0;
    for (const hut of this.huts) {
      const urgency = this.shortages.urgencyOf(hut.type as HutType);
      for (const resource of hutResources) {
        const waiting = this.unclaimedAt(hut, resource);
        if (waiting < 1 || urgency < highestUrgency || (urgency === highestUrgency && waiting <= mostWaiting)) continue;
        highestUrgency = urgency;
        mostWaiting = waiting;
        best = { resource, from: hut, to: this.camp, isTaken: false };
      }
    }
    return best;
  }

  /** Units in a Building that nobody is on the way to take. A Building only ever gives away one kind of Resource. */
  private unclaimedAt(building: Building, resource: Resource): number {
    return building.resources[resource] - (this.toBeTaken.get(building) ?? 0);
  }
}

/** Whether a Building Site still waits for Wood. */
function needsWood(site: Building): boolean {
  return site.progress < 1 && site.resources.wood < site.woodCost;
}

function add(units: Map<Building, number>, building: Building, change: number): void {
  units.set(building, (units.get(building) ?? 0) + change);
}
