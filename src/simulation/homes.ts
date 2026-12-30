import type { Construction } from './construction';
import type { Building, Clock, Villager } from './state';
import type { MutableVillager } from './villagers';

/** The Homes of a People: when a new one is started, and who lives where. */
export class Homes {
  /** Steps until the Villagers without a Home may look for a spot again. */
  private stepsToNextStart = 0;
  /** The finished Homes, by Building id. */
  private readonly finished = new Map<number, Building>();

  constructor(
    private readonly villagers: readonly MutableVillager[],
    private readonly construction: Construction,
    private readonly clock: Clock,
    private readonly stepsBetweenStarts: number,
  ) {}

  /**
   * Let the Villagers without a Home start one, if they need to: when the Homes
   * under construction do not have room for them all. At night they are asleep.
   */
  advance(): void {
    if (this.stepsToNextStart > 0) {
      this.stepsToNextStart -= 1;
      return;
    }
    if (this.clock.isNight || this.homelessCount() <= this.roomUnderConstruction()) return;
    this.stepsToNextStart = this.stepsBetweenStarts;
    this.construction.start('home');
  }

  /** The Home a Villager lives in, or null when it has none. */
  homeOf(villager: Villager): Building | null {
    return villager.home === null ? null : (this.finished.get(villager.home) ?? null);
  }

  /** A Home is finished: Villagers without one move in, as many as it has room for. */
  open(home: Building): void {
    this.finished.set(home.id, home);
    let room = home.room;
    for (const villager of this.villagers) {
      if (room <= 0) return;
      if (villager.home !== null) continue;
      villager.home = home.id;
      room -= 1;
    }
  }

  private homelessCount(): number {
    let count = 0;
    for (const villager of this.villagers) if (villager.home === null) count++;
    return count;
  }

  private roomUnderConstruction(): number {
    let room = 0;
    for (const site of this.construction.sites) room += site.room;
    return room;
  }
}
