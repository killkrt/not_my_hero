import type { HutType } from './construction';
import type { BuildingsSettings } from './settings';
import type { Building, Villager } from './state';
import type { MutableVillager } from './villagers';

/** The Jobs of a People: which places the finished huts offer, and who has them. */
export class Jobs {
  /** The finished huts, the oldest first. */
  readonly huts: Building[] = [];
  private readonly hutsById = new Map<number, Building>();
  /** How many Job places are taken, by hut id. */
  private readonly taken = new Map<number, number>();
  /** How many Villagers have their Job in a hut of each type. */
  private readonly workers = new Map<HutType, number>();

  constructor(
    private readonly settings: BuildingsSettings,
    private readonly villagers: readonly MutableVillager[],
  ) {}

  /** A hut is finished: Laborers take its Job places, the nearest Laborer first. Whoever takes one keeps it. */
  open(hut: Building): void {
    this.huts.push(hut);
    this.hutsById.set(hut.id, hut);
    const type = hut.type as HutType;
    let taken = 0;
    while (taken < hut.jobPlaces && this.hasTakers(type)) {
      const laborer = this.nearestLaborer(hut);
      if (!laborer) break;
      laborer.job = hut.id;
      taken += 1;
      this.workers.set(type, (this.workers.get(type) ?? 0) + 1);
    }
    this.taken.set(hut.id, taken);
  }

  /** Whether somebody would take one more Job in a hut of this type: only a share of the Villagers does. */
  hasTakers(type: HutType): boolean {
    // Shares such as 0.3 are not exact: do not let 2.9999999 workers count as 2.
    const most = Math.floor(this.villagers.length * this.settings[type].workerShare + 1e-6);
    return (this.workers.get(type) ?? 0) < most;
  }

  hasFreePlace(type: HutType): boolean {
    return this.huts.some((hut) => hut.type === type && (this.taken.get(hut.id) ?? 0) < hut.jobPlaces);
  }

  /** The hut a Villager has its Job in, or null for a Laborer. */
  hutOf(villager: Villager): Building | null {
    return villager.job === null ? null : (this.hutsById.get(villager.job) ?? null);
  }

  private nearestLaborer(hut: Building): MutableVillager | null {
    let nearest: MutableVillager | null = null;
    let nearestSquared = Infinity;
    for (const villager of this.villagers) {
      if (villager.job !== null) continue;
      const dx = villager.x - hut.x;
      const dy = villager.y - hut.y;
      const squared = dx * dx + dy * dy;
      if (squared >= nearestSquared) continue;
      nearest = villager;
      nearestSquared = squared;
    }
    return nearest;
  }
}
