import type { Activity, Exertion } from './activities';
import type { Construction, MutableBuilding } from './construction';
import { paceOf } from './needs';
import type { ConstructionSettings, NeedSettings } from './settings';
import type { Shortages } from './shortages';
import type { Errand, MutableVillager, Walker } from './villagers';

/**
 * Building: Laborers work side by side at a Building Site that has all its
 * Wood until it is finished, the most pressing site first.
 */
export class Build implements Activity {
  readonly name = 'build';
  /** The Building Site each Villager works at or is on its way to, by Villager id. */
  private readonly workplaces = new Map<number, MutableBuilding>();

  constructor(
    private readonly settings: ConstructionSettings,
    private readonly needs: NeedSettings,
    private readonly stepSeconds: number,
    private readonly construction: Construction,
    private readonly shortages: Shortages,
    private readonly walker: Walker,
  ) {}

  urgency(villager: MutableVillager): number {
    if (villager.job !== null) return 0;
    return this.workplaceOf(villager) || this.findWorkplace() ? this.settings.buildUrge : 0;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    const site = this.workplaceOf(villager) ?? this.findWorkplace();
    if (!site) return 'awake';
    this.workplaces.set(villager.id, site);
    if (this.walker.goBeside(villager, errand, site)) {
      villager.isBuilding = true;
      this.construction.work(site, paceOf(villager, this.needs) * this.stepSeconds);
    }
    return 'working';
  }

  interrupted(villager: MutableVillager): void {
    this.workplaces.delete(villager.id);
  }

  /** Where a Villager already works, unless the others have finished it in the meantime. */
  private workplaceOf(villager: MutableVillager): MutableBuilding | null {
    const site = this.workplaces.get(villager.id);
    return site && site.progress < 1 ? site : null;
  }

  private findWorkplace(): MutableBuilding | null {
    return this.shortages.mostPressingSite(
      (site) => site.resources.wood >= site.woodCost && this.buildersAt(site) < this.settings.buildersPerSite,
    );
  }

  private buildersAt(site: MutableBuilding): number {
    let count = 0;
    for (const workplace of this.workplaces.values()) if (workplace === site) count++;
    return count;
  }
}
