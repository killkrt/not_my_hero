import type { Activity, Exertion } from './activities';
import type { Hut, HutType } from './construction';
import { plantsInReach } from './harvest';
import type { Harvest, Plant } from './harvest';
import type { Grid } from './grid';
import type { Jobs } from './jobs';
import { paceOf } from './needs';
import type { BuildingsSettings, JobSettings, NeedSettings } from './settings';
import { putResource } from './stock';
import type { Errand, MutableVillager, Walker } from './villagers';

/** Where a Villager is in its work. It is kept when the Villager eats or rests, and goes on afterwards. */
interface Progress {
  /** The plant the Villager works at or is on its way to. One unit on it is kept for this Villager. */
  plant: Plant | null;
  /** How long gathering from that plant still takes at normal pace, in seconds. */
  secondsLeft: number;
  /** The hut that what it gathers is for. */
  hut: Hut;
  /** Whether the Villager has a unit for that hut in its hands. */
  isLoaded: boolean;
}

/**
 * Doing one's Job in a hut: go to the nearest plant within the hut's work
 * radius that has something to give, gather one unit of its Resource (fell a
 * tree, or pick Berries from a bush), carry it to the hut, and start again.
 */
export class Work implements Activity {
  readonly name = 'work';
  /** By Villager id. */
  private readonly progress = new Map<number, Progress>();
  /** How many Villagers work at a plant or are on the way to it. A tree has work for one, a berry bush for several. */
  private readonly claims = new Map<Plant, number>();
  /** The plants within the work radius of each hut, the nearest first. */
  private readonly plantsOfHut = new Map<Hut, readonly Plant[]>();

  constructor(
    private readonly settings: JobSettings,
    /** How urgent it is to bring what is in hand to the hut. */
    private readonly deliverUrge: number,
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
    const progress = this.progress.get(villager.id);
    // What is in hand still goes to the hut it was gathered for, also when the Villager has left that Job.
    if (progress?.isLoaded) return this.deliverUrge;
    if (progress && progress.hut !== hut) this.giveUp(villager, progress);
    if (!hut) return 0;
    return this.progress.get(villager.id)?.plant || this.findPlant(hut) ? this.settings.workUrge : 0;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    const progress = this.progress.get(villager.id) ?? this.begin(villager);
    if (!progress) return 'awake';
    const { hut } = progress;
    const harvest = this.harvests[hut.type];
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
        this.letGoOfPlant(progress);
      } else {
        villager.gathering = harvest.resource;
      }
    }
    return 'working';
  }

  private begin(villager: MutableVillager): Progress | null {
    const hut = this.jobs.hutOf(villager);
    if (!hut) return null;
    const progress: Progress = { plant: null, secondsLeft: 0, hut, isLoaded: false };
    this.progress.set(villager.id, progress);
    return progress;
  }

  /** The Villager has left the hut it worked for: its plant is free for the others. */
  private giveUp(villager: MutableVillager, progress: Progress): void {
    this.letGoOfPlant(progress);
    this.progress.delete(villager.id);
  }

  private letGoOfPlant(progress: Progress): void {
    if (progress.plant) this.claims.set(progress.plant, this.claimsOn(progress.plant) - 1);
    progress.plant = null;
  }

  private claimPlant(hut: Hut, progress: Progress): Plant | null {
    const plant = this.findPlant(hut);
    if (!plant) return null;
    this.claims.set(plant, this.claimsOn(plant) + 1);
    progress.secondsLeft = this.buildings[hut.type].gatherSeconds;
    return plant;
  }

  /** The nearest plant of a hut that has something to give that nobody has claimed. */
  private findPlant(hut: Hut): Plant | null {
    const { type } = hut;
    let plants = this.plantsOfHut.get(hut);
    if (!plants) {
      plants = plantsInReach(this.grid, hut, this.buildings[type].workRadius, this.harvests[type].plants);
      this.plantsOfHut.set(hut, plants);
    }
    for (const plant of plants) if (this.harvests[type].unitsOn(plant) > this.claimsOn(plant)) return plant;
    return null;
  }

  private claimsOn(plant: Plant): number {
    return this.claims.get(plant) ?? 0;
  }
}
