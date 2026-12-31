import type { Construction, Hut, HutType } from './construction';
import { Cooldown } from './cooldown';
import type { Jobs } from './jobs';
import { hutTypes } from './shortages';
import type { Shortages } from './shortages';
import type { Clock } from './state';
import type { WorkChoice } from './workChoice';

/** The huts of a People: when a new one is started. */
export class Huts {
  private readonly cooldown: Cooldown;
  /** For each hut type, the time that the last hut finished still has to show whether it is enough. */
  private readonly trials: Readonly<Record<HutType, Cooldown>>;

  constructor(
    private readonly shortages: Shortages,
    private readonly construction: Construction,
    private readonly jobs: Jobs,
    private readonly workChoice: WorkChoice,
    private readonly clock: Clock,
    stepsBetweenStarts: number,
    stepsOnTrial: number,
  ) {
    this.cooldown = new Cooldown(stepsBetweenStarts);
    this.trials = { woodcuttersHut: new Cooldown(stepsOnTrial), gatherersHut: new Cooldown(stepsOnTrial) };
  }

  /** A hut is finished: it offers its Job places, and no other of its type is started for some time. */
  open(hut: Hut): void {
    this.jobs.open(hut);
    this.trials[hut.type].restart();
  }

  /**
   * Let the Villagers start a hut against the most urgent shortage that a Zone
   * can answer, if there is any and somebody is needed more there than in the
   * work it has. At night they are asleep.
   */
  advance(): void {
    this.freeTheFirstHuts();
    const isTime = this.cooldown.passStep();
    const typesPastTrial = hutTypes.filter((type) => this.trials[type].passStep());
    if (!isTime || this.clock.isNight) return;
    const wanted = typesPastTrial.filter(
      (type) => this.shortages.urgencyOf(type) > 0 && !this.hasRoom(type) && this.workChoice.hasTakers(type),
    );
    if (wanted.length === 0) return;
    this.cooldown.restart();
    wanted.sort((a, b) => this.shortages.urgencyOf(b) - this.shortages.urgencyOf(a));
    for (const type of wanted) if (this.construction.start(type)) return;
  }

  /**
   * The first hut of each type is free when Wood is lacking: a People that has not Wood enough for it builds it with
   * what is already there. Without a woodcutter's hut no Wood ever comes, and without a gatherer's hut no food. The next
   * huts always cost their Wood.
   */
  private freeTheFirstHuts(): void {
    const { construction, shortages } = this;
    for (const site of construction.sites) {
      if (site.type === 'home' || construction.hasFinished(site.type)) continue;
      if (shortages.woodAtHand() < site.woodCost - site.resources.wood) construction.forgoMissingWood(site);
    }
  }

  /** Whether a hut of this type is under construction or still has a free Job place. */
  private hasRoom(type: HutType): boolean {
    return this.construction.sites.some((site) => site.type === type) || this.jobs.hutWithFreePlace(type) !== null;
  }
}
