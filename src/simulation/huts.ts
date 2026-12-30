import type { Construction, HutType } from './construction';
import type { Jobs } from './jobs';
import type { Shortages } from './shortages';
import type { Clock } from './state';

const hutTypes: readonly HutType[] = ['woodcuttersHut'];

/** The huts of a People: when a new one is started. */
export class Huts {
  /** Steps until the Villagers may look for a spot again. */
  private stepsToNextStart = 0;

  constructor(
    private readonly shortages: Shortages,
    private readonly construction: Construction,
    private readonly jobs: Jobs,
    private readonly clock: Clock,
    private readonly stepsBetweenStarts: number,
  ) {}

  /**
   * Let the Villagers start a hut against the most urgent shortage that a Zone
   * can answer, if there is any and somebody is free to work there. At night
   * they are asleep.
   */
  advance(): void {
    if (this.stepsToNextStart > 0) {
      this.stepsToNextStart -= 1;
      return;
    }
    if (this.clock.isNight) return;
    const wanted = hutTypes.filter(
      (type) => this.shortages.urgencyOf(type) > 0 && !this.hasRoom(type) && this.jobs.hasTakers(type),
    );
    if (wanted.length === 0) return;
    this.stepsToNextStart = this.stepsBetweenStarts;
    wanted.sort((a, b) => this.shortages.urgencyOf(b) - this.shortages.urgencyOf(a));
    for (const type of wanted) if (this.construction.start(type)) return;
  }

  /** Whether a hut of this type is under construction or still has a free Job place. */
  private hasRoom(type: HutType): boolean {
    return this.construction.sites.some((site) => site.type === type) || this.jobs.hasFreePlace(type);
  }
}
