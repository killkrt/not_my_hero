import type { Activity, Exertion } from './activities';
import type { HutType } from './construction';
import { plantsInReach } from './harvest';
import type { Harvest, Plant } from './harvest';
import type { Grid } from './grid';
import type { Jobs } from './jobs';
import { paceOf } from './needs';
import type { BuildingsSettings, JobSettings, NeedSettings } from './settings';
import type { Building } from './state';
import { putResource } from './stock';
import type { Errand, MutableVillager, Walker } from './villagers';

/** Where a Villager is in its work. It is kept when the Villager eats or rests, and goes on afterwards. */
interface Progress {
  /** The plant the Villager works at or is on its way to. Nobody else goes for it. */
  plant: Plant | null;
  /** How long gathering from that plant still takes at normal pace, in seconds. */
  secondsLeft: number;
  /** Whether what the Villager has in its hands is for its hut. */
  isLoaded: boolean;
}

/**
 * Doing one's Job in a hut: go to the nearest plant within the hut's work
 * radius, gather one unit of its Resource (for a tree: fell it), carry it to
 * the hut, and start again.
 */
export class Work implements Activity {
  readonly name = 'work';
  /** By Villager id. */
  private readonly progress = new Map<number, Progress>();
  /** The plants that somebody works at or is on the way to. */
  private readonly claimed = new Set<Plant>();
  /** The plants within the work radius of each hut, the nearest first. */
  private readonly plantsOfHut = new Map<Building, readonly Plant[]>();

  constructor(
    private readonly settings: JobSettings,
    private readonly needs: NeedSettings,
    private readonly buildings: BuildingsSettings,
    private readonly stepSeconds: number,
    private readonly jobs: Jobs,
    private readonly harvests: Readonly<Record<HutType, Harvest>>,
    private readonly grid: Grid,
    private readonly walker: Walker,
  ) {}

  urgency(villager: MutableVillager): number {
    const hut = this.jobs.hutOf(villager);
    if (!hut) return 0;
    const progress = this.progress.get(villager.id);
    const hasWork = progress?.isLoaded || progress?.plant || this.findPlant(hut);
    return hasWork ? this.settings.workUrge : 0;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    const hut = this.jobs.hutOf(villager);
    if (!hut) return 'awake';
    const harvest = this.harvests[hut.type as HutType];
    const progress = this.progressOf(villager);
    if (progress.isLoaded) {
      if (this.walker.goBeside(villager, errand, hut)) {
        putResource(hut, harvest.resource);
        villager.carrying = null;
        progress.isLoaded = false;
      }
      return 'working';
    }

    progress.plant ??= this.claimPlant(hut, progress);
    const { plant } = progress;
    if (plant && this.walker.goNear(villager, errand, plant)) {
      progress.secondsLeft -= paceOf(villager, this.needs) * this.stepSeconds;
      // Many small steps never add up exactly: what is left of the last one is not worth another.
      if (progress.secondsLeft < 1e-6) {
        harvest.take(plant);
        villager.carrying = harvest.resource;
        progress.isLoaded = true;
        progress.plant = null;
        this.claimed.delete(plant);
      }
    }
    return 'working';
  }

  private progressOf(villager: MutableVillager): Progress {
    let progress = this.progress.get(villager.id);
    if (!progress) {
      progress = { plant: null, secondsLeft: 0, isLoaded: false };
      this.progress.set(villager.id, progress);
    }
    return progress;
  }

  private claimPlant(hut: Building, progress: Progress): Plant | null {
    const plant = this.findPlant(hut);
    if (!plant) return null;
    this.claimed.add(plant);
    progress.secondsLeft = this.buildings[hut.type as HutType].gatherSeconds;
    return plant;
  }

  /** The nearest plant of a hut that has something to give and that nobody has claimed. */
  private findPlant(hut: Building): Plant | null {
    const type = hut.type as HutType;
    let plants = this.plantsOfHut.get(hut);
    if (!plants) {
      plants = plantsInReach(this.grid, hut, this.buildings[type].workRadius, this.harvests[type].plants);
      this.plantsOfHut.set(hut, plants);
    }
    for (const plant of plants) if (this.harvests[type].isReady(plant) && !this.claimed.has(plant)) return plant;
    return null;
  }
}
