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
  }

  /**
   * How badly the People needs what a hut type brings: 0 when it is not short
   * of it, up to 1 when all that is wanted is missing, and more when it takes
   * more than that. The scale is the same for every shortage, so that they can
   * be compared.
   */
  urgencyOf(type: BuildableType): number {
    return type === 'home' ? 0 : this.urgencies[type];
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

  /** The Wood at the Camp, and what Laborers carry from there to a Building Site or the other way round. */
  woodAtHand(): number {
    let wood = this.camp.resources.wood;
    for (const villager of this.villagers) if (villager.carrying === 'wood') wood += 1;
    return wood;
  }

  /** The Wood at hand that no Building Site needs. Below 0 when the sites need more than there is. */
  private woodToSpare(): number {
    let wood = this.woodAtHand();
    for (const site of this.construction.sites) wood -= Math.max(site.woodCost - site.resources.wood, 0);
    return wood;
  }
}

/** How much of what is wanted is missing, as a share of it. */
function shareMissing(available: number, wanted: number): number {
  return Math.max(wanted - available, 0) / Math.max(wanted, 1);
}
