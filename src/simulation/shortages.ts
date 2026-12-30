import type { BuildableType, Construction, HutType, MutableBuilding } from './construction';
import type { ShortageSettings } from './settings';
import type { Building, Villager } from './state';

/**
 * What the People is short of, measured once per step.
 *
 * Each hut type answers one shortage. To add one, measure it in `advance`.
 */
export class Shortages {
  private readonly urgencies: Record<HutType, number> = { woodcuttersHut: 0, gatherersHut: 0 };
  /**
   * Whether the People is down to its last Wood: it is short of food, no woodcutter's hut stands, and the Camp has not
   * Wood enough for a gatherer's hut as well. That Wood has to go into a woodcutter's hut, or no more would ever come
   * and nothing could be built again. Food can wait: a starving Villager is slow, but does not die.
   */
  isOnLastWood = false;

  constructor(
    private readonly settings: ShortageSettings,
    private readonly camp: Building,
    private readonly construction: Construction,
    private readonly villagers: readonly Villager[],
  ) {}

  /** Measure the shortages again. */
  advance(): void {
    this.urgencies.woodcuttersHut = shareMissing(this.woodToSpare(), this.settings.woodWanted);
    const berriesWanted = this.settings.berriesWantedPerVillager * this.villagers.length;
    this.urgencies.gatherersHut = shareMissing(this.camp.resources.berries, berriesWanted);
    this.isOnLastWood =
      this.urgencies.gatherersHut > 0 &&
      !this.construction.hasFinished('woodcuttersHut') &&
      this.camp.resources.wood <
        this.construction.woodNeededFor('woodcuttersHut') + this.construction.woodNeededFor('gatherersHut');
  }

  /**
   * How badly the People needs what a hut type brings: 0 when it is not short
   * of it, up to 1 when all that is wanted is missing, and more when it takes
   * more than that. The scale is the same for every shortage, so that they can
   * be compared. Nothing is more urgent than a woodcutter's hut when the People
   * is on its last Wood.
   */
  urgencyOf(type: BuildableType): number {
    if (type === 'home') return 0;
    return type === 'woodcuttersHut' && this.isOnLastWood ? Infinity : this.urgencies[type];
  }

  /**
   * The Building Site to take care of first, among those that `accepts` lets
   * through: one that answers a shortage before any other, the most urgent
   * shortage first, and the oldest site among equals. Otherwise the Homes could
   * use up the Wood that the first woodcutter's hut takes, and no more would come.
   */
  mostPressingSite(accepts: (site: MutableBuilding) => boolean): MutableBuilding | null {
    let best: MutableBuilding | null = null;
    let bestUrgency = -1;
    for (const site of this.construction.sites) {
      const urgency = this.urgencyOf(site.type as BuildableType);
      if (urgency <= bestUrgency || !accepts(site)) continue;
      best = site;
      bestUrgency = urgency;
    }
    return best;
  }

  /** The Wood of the Camp that no Building Site needs. Below 0 when the sites need more than there is. */
  private woodToSpare(): number {
    let wood = this.camp.resources.wood;
    for (const site of this.construction.sites) wood -= Math.max(site.woodCost - site.resources.wood, 0);
    // Wood in the hands of a Laborer has left one of the two and is on its way to the other: it is not missing.
    for (const villager of this.villagers) if (villager.carrying === 'wood') wood += 1;
    return wood;
  }
}

/** How much of what is wanted is missing, as a share of it. */
function shareMissing(available: number, wanted: number): number {
  return Math.max(wanted - available, 0) / Math.max(wanted, 1);
}
