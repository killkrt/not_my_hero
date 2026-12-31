import type { Construction, HutType } from './construction';
import { Cooldown } from './cooldown';
import type { Jobs } from './jobs';
import type { Shortages } from './shortages';
import type { Clock } from './state';

/** Every hut type. Written as a record, so that the compiler tells when one is missing. */
const everyHutType: Readonly<Record<HutType, true>> = { woodcuttersHut: true, gatherersHut: true };
const hutTypes = Object.keys(everyHutType) as readonly HutType[];

/** The huts of a People: when a new one is started. */
export class Huts {
  private readonly cooldown: Cooldown;

  constructor(
    private readonly shortages: Shortages,
    private readonly construction: Construction,
    private readonly jobs: Jobs,
    private readonly clock: Clock,
    stepsBetweenStarts: number,
  ) {
    this.cooldown = new Cooldown(stepsBetweenStarts);
  }

  /**
   * Let the Villagers start a hut against the most urgent shortage that a Zone
   * can answer, if there is any and somebody is free to work there. At night
   * they are asleep.
   */
  advance(): void {
    this.freeTheFirstWoodcuttersHut();
    if (!this.cooldown.passStep()) return;
    if (this.clock.isNight) return;
    const wanted = hutTypes.filter(
      (type) => this.shortages.urgencyOf(type) > 0 && !this.hasRoom(type) && this.jobs.hasTakers(type),
    );
    if (wanted.length === 0) return;
    this.cooldown.restart();
    wanted.sort((a, b) => this.shortages.urgencyOf(b) - this.shortages.urgencyOf(a));
    for (const type of wanted) if (this.construction.start(type)) return;
  }

  /**
   * The first woodcutter's hut is free when Wood is lacking. Without one no Wood ever comes, so a People that has not
   * Wood enough for it builds it with what is already there. The next huts always cost their Wood.
   */
  private freeTheFirstWoodcuttersHut(): void {
    const { construction, shortages } = this;
    const site = construction.sites.find(({ type }) => type === 'woodcuttersHut');
    if (!site || construction.hasFinished('woodcuttersHut')) return;
    if (shortages.woodAtHand() < site.woodCost - site.resources.wood) construction.forgoMissingWood(site);
  }

  /** Whether a hut of this type is under construction or still has a free Job place. */
  private hasRoom(type: HutType): boolean {
    return this.construction.sites.some((site) => site.type === type) || this.jobs.hasFreePlace(type);
  }
}
