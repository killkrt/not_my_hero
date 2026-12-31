import type { Hut, HutType } from './construction';
import type { Villager } from './state';
import type { MutableVillager } from './villagers';

/** The Jobs of a People: which places the finished huts offer, and who has them. `WorkChoice` decides who takes which. */
export class Jobs {
  /** The finished huts, the oldest first. */
  readonly huts: Hut[] = [];
  private readonly hutsById = new Map<number, Hut>();
  /** How many Job places are taken, by hut id. */
  private readonly taken = new Map<number, number>();
  /** How many Villagers have their Job in a hut of each type. */
  private readonly workers: Record<HutType, number> = { woodcuttersHut: 0, gatherersHut: 0 };

  constructor(private readonly villagers: readonly Villager[]) {}

  /** A hut is finished: it offers its Job places from now on. */
  open(hut: Hut): void {
    this.huts.push(hut);
    this.hutsById.set(hut.id, hut);
  }

  /** How many Villagers have their Job in a hut of a type, or none at all for `laborer`. */
  countIn(work: HutType | 'laborer'): number {
    if (work !== 'laborer') return this.workers[work];
    return this.villagers.length - this.workers.woodcuttersHut - this.workers.gatherersHut;
  }

  /** The oldest hut of a type with a free Job place, or null when they are all taken. */
  hutWithFreePlace(type: HutType): Hut | null {
    return this.huts.find((hut) => hut.type === type && this.takenIn(hut) < hut.jobPlaces) ?? null;
  }

  /** The hut a Villager has its Job in, or null for a Laborer. */
  hutOf(villager: Villager): Hut | null {
    return villager.job === null ? null : (this.hutsById.get(villager.job) ?? null);
  }

  /** Give a Villager a free Job place in a hut, or with null make a Laborer of it. It leaves the Job it had. */
  assign(villager: MutableVillager, hut: Hut | null): void {
    const before = this.hutOf(villager);
    if (before) this.change(before, -1);
    if (hut) this.change(hut, 1);
    villager.job = hut ? hut.id : null;
  }

  private change(hut: Hut, by: number): void {
    this.taken.set(hut.id, this.takenIn(hut) + by);
    this.workers[hut.type] += by;
  }

  private takenIn(hut: Hut): number {
    return this.taken.get(hut.id) ?? 0;
  }
}
