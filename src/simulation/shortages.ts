import type { BuildableType, BuildingSite, Construction, HutType } from './construction';
import type { ShortageSettings } from './settings';
import type { Building, Resource, Villager } from './state';

/** What the workers of each hut type bring. A record, so that the compiler tells when a hut type is missing. */
export const resourceOf: Readonly<Record<HutType, Resource>> = { woodcuttersHut: 'wood', gatherersHut: 'berries' };
export const hutTypes = Object.keys(resourceOf) as readonly HutType[];

/**
 * What the People is short of, measured once per step.
 *
 * Each hut type answers one shortage. To add one, measure it in `advance`.
 */
export class Shortages {
  /** How much there is to spare of what each hut type brings. */
  private readonly available: Record<HutType, number> = { woodcuttersHut: 0, gatherersHut: 0 };

  constructor(
    private readonly settings: ShortageSettings,
    private readonly camp: Building,
    private readonly construction: Construction,
    private readonly villagers: readonly Villager[],
    private readonly hungryAt: number,
  ) {}

  /** Measure the shortages again. */
  advance(): void {
    // However much Wood the Building Sites want, it is no more urgent than all of it missing. Hungry Villagers, who eat
    // the next Berries at once, can make food more urgent than that.
    this.available.woodcuttersHut = Math.max(this.woodToSpare(), 0);
    let hungry = 0;
    for (const villager of this.villagers) if (villager.hunger >= this.hungryAt) hungry += 1;
    this.available.gatherersHut = this.camp.resources.berries - hungry;
  }

  /**
   * How badly the People needs what a hut type brings: 0 when it is not short of
   * it, 1 when all that is wanted is missing, and above that only for food while
   * Villagers are hungry. The scale is the same for every shortage, so that they
   * can be compared. `onTop` is how many units to count besides those at the Camp.
   */
  urgencyOf(type: BuildableType, onTop = 0): number {
    return type === 'home' ? 0 : shareMissing(this.available[type] + onTop, this.wanted(type));
  }

  private wanted(type: HutType): number {
    const { woodWanted, berriesWantedPerVillager } = this.settings;
    return type === 'woodcuttersHut' ? woodWanted : berriesWantedPerVillager * this.villagers.length;
  }

  /**
   * The Building Site to take care of first, among those that `accepts` lets
   * through: one that answers a shortage before any other, the most urgent
   * shortage first, and the oldest site among equals. Otherwise the Homes could
   * use up the Wood that the first woodcutter's hut takes, and no more would come.
   */
  mostPressingSite(accepts: (site: BuildingSite) => boolean): BuildingSite | null {
    let best: BuildingSite | null = null;
    let bestUrgency = -1;
    for (const site of this.construction.sites) {
      const urgency = this.urgencyOf(site.type);
      if (urgency <= bestUrgency || !accepts(site)) continue;
      best = site;
      bestUrgency = urgency;
    }
    return best;
  }

  /** The Wood at the Camp and in the hands of the Villagers. */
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
export function shareMissing(available: number, wanted: number): number {
  return Math.max(wanted - available, 0) / Math.max(wanted, 1);
}
