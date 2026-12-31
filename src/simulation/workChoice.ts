import type { Construction, Hut, HutType } from './construction';
import type { Jobs } from './jobs';
import type { JobSettings } from './settings';
import { hutTypes, resourceOf, shareMissing } from './shortages';
import type { Shortages } from './shortages';
import type { Building, Clock, Position } from './state';
import type { MutableVillager } from './villagers';

/** What a Villager can work as: in a hut of some type, or as a Laborer. */
type Work = HutType | 'laborer';
const works: readonly Work[] = [...hutTypes, 'laborer'];

/**
 * Who does which work: the Villagers move between the huts and the work of a
 * Laborer as the needs of their People change.
 *
 * Each kind of work has a need, on the scale of the shortages: 0 when nothing
 * is missing, 1 when everything is.
 *
 * - Workers in a hut are needed as much as the People is short of what they
 *   bring. What waits in the huts already is not missing: it takes carrying,
 *   not more gathering.
 * - Laborers are needed as far as there are fewer than it takes for all that
 *   waits to be carried and built.
 *
 * Laborers come first: when the need for them is great (`worthChanging`), workers
 * leave their huts and no Laborer takes a Job. Otherwise Laborers take the free
 * places of the huts that are needed more, and a worker goes over to another hut
 * type that is needed clearly more. Nobody goes back and forth over a trifle, and
 * whoever has changed stays with its new work for some time (`daysInSameWork`).
 */
export class WorkChoice {
  private step = 0;
  /** The step from which a Villager may change again, by Villager id. Those who never changed may at any time. */
  private readonly freeFrom = new Map<number, number>();
  /** How much more workers are needed in the huts of each type. */
  private readonly needs: Record<HutType, number> = { woodcuttersHut: 0, gatherersHut: 0 };
  /** How many Laborers it takes for what waits to be carried and built. */
  private laborersWanted = 0;

  constructor(
    private readonly settings: JobSettings,
    /** For how many steps a Villager stays with the work it has taken up. */
    private readonly stepsInSameWork: number,
    private readonly villagers: readonly MutableVillager[],
    private readonly jobs: Jobs,
    private readonly shortages: Shortages,
    private readonly construction: Construction,
    private readonly camp: Building,
    private readonly clock: Clock,
  ) {}

  /** Let the Villagers change work, one after another, for as long as it helps. At night they are asleep. */
  advance(): void {
    this.step += 1;
    if (this.clock.isNight) return;
    this.measure();
    while (this.changeOne());
  }

  /** Whether somebody would leave its work for a place in one more hut of this type, now or once it may change. */
  hasTakers(type: HutType): boolean {
    this.measure();
    return works.some((from) => this.gain(from, type) > 0);
  }

  private measure(): void {
    let waiting = 0;
    for (const type of hutTypes) {
      let gathered = 0;
      for (const hut of this.jobs.huts) if (hut.type === type) gathered += hut.resources[resourceOf[type]];
      this.needs[type] = this.shortages.urgencyOf(type, gathered);
      waiting += gathered;
    }
    let woodToBring = 0;
    let sitesToBuild = 0;
    for (const site of this.construction.sites) {
      if (site.resources.wood < site.woodCost) woodToBring += site.woodCost - site.resources.wood;
      else sitesToBuild += 1;
    }
    waiting += Math.min(woodToBring, this.camp.resources.wood);
    this.laborersWanted = Math.ceil(waiting / this.settings.unitsPerLaborer) + sitesToBuild;
  }

  /** Let the one change happen that helps most. Returns false when none helps, or nobody is free to make it. */
  private changeOne(): boolean {
    let best: { villager: MutableVillager; hut: Hut | null } | null = null;
    let bestGain = 0;
    for (const to of works) {
      const hut = to === 'laborer' ? null : this.jobs.hutWithFreePlace(to);
      if (to !== 'laborer' && !hut) continue;
      for (const from of works) {
        const gain = this.gain(from, to);
        if (gain <= bestGain) continue;
        const villager = this.whoLeaves(from, hut);
        if (!villager) continue;
        best = { villager, hut };
        bestGain = gain;
      }
    }
    if (!best) return false;
    this.jobs.assign(best.villager, best.hut);
    this.freeFrom.set(best.villager.id, this.step + this.stepsInSameWork);
    return true;
  }

  /** How much one Villager more would help in another kind of work than the one it has. 0 or less: it stays. */
  private gain(from: Work, to: Work): number {
    if (from === to || this.isLastIn(from)) return 0;
    const { worthChanging } = this.settings;
    if (to === 'laborer') {
      // Whatever is short, bringing in what is gathered already comes before gathering more.
      const need = this.needForLaborers(0);
      return need >= worthChanging ? need : 0;
    }
    if (from === 'laborer') {
      const needWithoutIt = this.needForLaborers(-1);
      return needWithoutIt < worthChanging ? this.needs[to] - needWithoutIt : 0;
    }
    const gain = this.needs[to] - this.needs[from];
    return gain >= worthChanging ? gain : 0;
  }

  /** The share that is missing of the Laborers it takes, with some more or fewer than there are. */
  private needForLaborers(more: number): number {
    return shareMissing(this.jobs.countIn('laborer') + more, this.laborersWanted);
  }

  /**
   * The last Laborer never takes a Job, or what the others gather would lie in the huts. The last woodcutter and the last
   * gatherer stay too, unless there are too few Villagers for every kind of work. One all alone does each in its turn.
   */
  private isLastIn(work: Work): boolean {
    const fewestVillagers = work === 'laborer' ? 2 : works.length + 1;
    return this.jobs.countIn(work) <= 1 && this.villagers.length >= fewestVillagers;
  }

  /**
   * Who changes among those with this work that may: the nearest one to its new hut. When some give up their Jobs, the
   * one from the hut farthest from the Camp does, where a unit takes longest to carry away.
   */
  private whoLeaves(work: Work, newHut: Hut | null): MutableVillager | null {
    let best: MutableVillager | null = null;
    let shortest = Infinity;
    for (const villager of this.villagers) {
      if ((this.freeFrom.get(villager.id) ?? 0) > this.step) continue;
      const hut = this.jobs.hutOf(villager);
      if ((hut?.type ?? 'laborer') !== work) continue;
      const metres = newHut ? metresBetween(villager, newHut) : -metresBetween(hut ?? villager, this.camp);
      if (metres >= shortest) continue;
      best = villager;
      shortest = metres;
    }
    return best;
  }
}

function metresBetween(a: Position, b: Position): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}
