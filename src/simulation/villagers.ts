import { cellAt, isInsideMap } from './grid';
import type { Grid } from './grid';
import type { Path, Pathfinder } from './pathfinding';
import type { Random } from './random';
import type { VillagerSettings } from './settings';
import type { Building, Villager } from './state';
import type { TrailField } from './trails';

/** A Villager as the Simulation itself sees it: the same facts, but writable. */
type MutableVillager = { -readonly [K in keyof Villager]: Villager[K] };

/** What the Simulation keeps about a Villager and the state does not show. */
interface Errand {
  /** The route being walked, or null when the Villager stands still. */
  path: Path | null;
  /** Where in `path` the next waypoint is. */
  nextWaypoint: number;
  /** Steps the Villager still stands where it is before it strolls on. */
  pauseSteps: number;
}

/** How many times a Villager looks for a free spot to stand on before giving up. */
const SPOT_ATTEMPTS = 200;

/**
 * The Villagers of a People: who they are, where they are, and what each one
 * does at every step.
 *
 * For now a Villager has nothing to do, so it is always idle: it strolls from
 * spot to spot around the Camp, with a pause at each. Walking itself
 * (`walkTo`, `walk`) does not care why the Villager walks.
 */
export class Villagers {
  /** The Villagers as the state shows them. */
  readonly list: MutableVillager[] = [];
  /** One per Villager, at the same index as in `list`. */
  private readonly errands: Errand[] = [];
  private camp: Building | null = null;

  constructor(
    private readonly settings: VillagerSettings,
    private readonly stepSeconds: number,
    private readonly grid: Grid,
    private readonly pathfinder: Pathfinder,
    private readonly trails: TrailField,
    private readonly random: Random,
  ) {}

  /** Put the starting Villagers beside the Camp: on free ground at most `radius` metres from its centre. */
  settle(camp: Building, radius: number): void {
    this.camp = camp;
    for (let count = 0; count < this.settings.startingCount; count++) {
      const spot = this.pickFreeSpot(camp.x, camp.y, radius);
      if (!spot) continue;
      this.list.push({ id: this.list.length, x: spot.x, y: spot.y, activity: 'idle' });
      // Each one waits a different time before its first stroll, so they do not all set off together.
      this.errands.push({ path: null, nextWaypoint: 0, pauseSteps: this.pickPauseSteps(0) });
    }
  }

  /** Let every Villager act for one step. */
  advance(): void {
    for (let index = 0; index < this.list.length; index++) {
      const villager = this.list[index];
      const errand = this.errands[index];
      if (errand.path) {
        const arrived = this.walk(villager, errand);
        if (arrived) errand.pauseSteps = this.pickPauseSteps(this.settings.strollMinPauseSeconds);
      } else if (errand.pauseSteps > 0) {
        errand.pauseSteps -= 1;
      } else {
        this.stroll(villager, errand);
      }
    }
  }

  /** Set off for a random spot near the Camp. If the spot turns out unreachable, try another next step. */
  private stroll(villager: MutableVillager, errand: Errand): void {
    if (!this.camp) return;
    const radius = this.settings.strollRadius;
    const spot = this.pickFreeSpot(this.camp.x, this.camp.y, radius);
    if (!spot) return;
    // A stroll is short. Do not search half the map for a spot across the water.
    const side = 4 * radius + 8;
    this.walkTo(villager, errand, spot.x, spot.y, side * side);
  }

  /**
   * Start walking to a free position. Returns false, and leaves the Villager
   * as it was, when there is no route (see `Pathfinder.findPath`).
   */
  private walkTo(villager: MutableVillager, errand: Errand, x: number, y: number, maxCells?: number): boolean {
    const path = this.pathfinder.findPath(villager.x, villager.y, x, y, maxCells);
    if (!path) return false;
    errand.path = path;
    errand.nextWaypoint = 0;
    return true;
  }

  /** Walk along the route for one step. Returns true when the Villager has arrived. */
  private walk(villager: MutableVillager, errand: Errand): boolean {
    const path = errand.path;
    if (!path) return true;
    let metres = this.walkSpeed(villager) * this.stepSeconds;
    while (errand.nextWaypoint < path.length) {
      const dx = path[errand.nextWaypoint] - villager.x;
      const dy = path[errand.nextWaypoint + 1] - villager.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance > metres) {
        villager.x += (dx / distance) * metres;
        villager.y += (dy / distance) * metres;
        this.trails.wearDown(villager.x, villager.y, metres);
        return false;
      }
      villager.x = path[errand.nextWaypoint];
      villager.y = path[errand.nextWaypoint + 1];
      this.trails.wearDown(villager.x, villager.y, distance);
      metres -= distance;
      errand.nextWaypoint += 2;
    }
    errand.path = null;
    return true;
  }

  /** How fast a Villager walks now, in metres per second. */
  private walkSpeed(villager: Villager): number {
    return this.settings.walkSpeed * this.trails.speedFactorAt(villager.x, villager.y);
  }

  /** How long a Villager stands still before it strolls on, in steps. */
  private pickPauseSteps(minSeconds: number): number {
    const { strollMaxPauseSeconds } = this.settings;
    const seconds = minSeconds + this.random.next() * Math.max(strollMaxPauseSeconds - minSeconds, 0);
    return Math.round(seconds / this.stepSeconds);
  }

  /** A random spot a Villager can stand on, at most `radius` metres from (x, y). */
  private pickFreeSpot(x: number, y: number, radius: number): { x: number; y: number } | null {
    const { grid, random } = this;
    for (let attempt = 0; attempt < SPOT_ATTEMPTS; attempt++) {
      const dx = random.next() * 2 - 1;
      const dy = random.next() * 2 - 1;
      if (dx * dx + dy * dy > 1) continue;
      const spotX = x + dx * radius;
      const spotY = y + dy * radius;
      if (!isInsideMap(grid, spotX, spotY) || grid.walkBlocked[cellAt(grid, spotX, spotY)]) continue;
      return { x: spotX, y: spotY };
    }
    return null;
  }
}
