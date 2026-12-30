import { mostUrgent } from './activities';
import type { Activity, Exertion } from './activities';
import { cellAt, isInsideMap } from './grid';
import type { Grid } from './grid';
import { Eat, passNeeds, Rest } from './needs';
import type { Path, Pathfinder } from './pathfinding';
import type { Random } from './random';
import type { NeedSettings, VillagerSettings } from './settings';
import type { Building, Clock, Villager } from './state';
import type { TrailField } from './trails';

/** A Villager as the Simulation itself sees it: the same facts, but writable. */
export type MutableVillager = { -readonly [K in keyof Villager]: Villager[K] };

/** What the Simulation keeps about a Villager and the state does not show. */
export interface Errand {
  /** The route being walked, or null when the Villager stands still. */
  path: Path | null;
  /** Where in `path` the next waypoint is. */
  nextWaypoint: number;
  /** Steps the Villager still stands where it is before it strolls on. */
  pauseSteps: number;
}

/** What an activity needs to get a Villager somewhere. */
export interface Walker {
  /**
   * Bring the Villager beside a Building, one step at a time. Returns true
   * when it stands there. An activity that goes to one Building after another
   * calls this for the next one only once it has arrived at the one before.
   */
  goBeside(villager: MutableVillager, errand: Errand, building: Building): boolean;
}

/** How many times a Villager looks for a free spot to stand on before giving up. */
const SPOT_ATTEMPTS = 200;

/**
 * The Villagers of a People: who they are, where they are, and what each one
 * does at every step.
 *
 * What it does is the most urgent of its activities (see `Activity`). With none
 * urgent it is idle: it strolls from spot to spot around the Camp, with a pause
 * at each. Walking itself (`walkTo`, `walk`) does not care why the Villager walks.
 */
export class Villagers implements Walker {
  /** The Villagers as the state shows them. */
  readonly list: MutableVillager[] = [];
  /** One per Villager, at the same index as in `list`. */
  private readonly errands: Errand[] = [];
  private camp: Building | null = null;
  /** What a Villager with nothing urgent to do does. */
  private readonly idle: Activity = {
    name: 'idle',
    urgency: () => 0,
    act: (villager, errand) => this.strollAbout(villager, errand),
  };
  /** Everything else a Villager can choose to do. */
  private activities: readonly Activity[] = [];

  constructor(
    private readonly settings: VillagerSettings,
    private readonly stepSeconds: number,
    private readonly grid: Grid,
    private readonly pathfinder: Pathfinder,
    private readonly trails: TrailField,
    private readonly random: Random,
    private readonly needs: NeedSettings,
    private readonly clock: Clock,
  ) {}

  /** Put the starting Villagers beside the Camp: on free ground at most `radius` metres from its centre. */
  settle(camp: Building, radius: number): void {
    this.camp = camp;
    this.activities = [new Eat(this.needs, camp, this), new Rest(this.needs, camp, this, this.clock)];
    for (let count = 0; count < this.settings.startingCount; count++) {
      const spot = this.pickFreeSpot(camp.x, camp.y, radius);
      if (!spot) continue;
      this.list.push({
        id: this.list.length,
        x: spot.x,
        y: spot.y,
        activity: 'idle',
        hunger: this.random.next() * this.needs.startingLevelMax,
        starving: false,
        tiredness: this.random.next() * this.needs.startingLevelMax,
      });
      // Each one waits a different time before its first stroll, so they do not all set off together.
      this.errands.push({ path: null, nextWaypoint: 0, pauseSteps: this.pickPauseSteps(0) });
    }
  }

  /** Let every Villager act for one step. */
  advance(): void {
    for (let index = 0; index < this.list.length; index++) {
      const villager = this.list[index];
      const errand = this.errands[index];
      const activity = mostUrgent(this.activities, this.idle, villager);
      if (activity.name !== villager.activity) {
        villager.activity = activity.name;
        errand.path = null;
      }
      const exertion = activity.act(villager, errand);
      passNeeds(villager, exertion, this.needs, this.stepSeconds);
    }
  }

  goBeside(villager: MutableVillager, errand: Errand, building: Building): boolean {
    if (errand.path) {
      this.walk(villager, errand);
      return false;
    }
    // Beside means within a circle a little wider than the footprint is from corner to corner.
    const { x, y, width, depth } = building;
    const radius = Math.sqrt(width * width + depth * depth) / 2 + this.settings.besideDistance;
    const dx = villager.x - x;
    const dy = villager.y - y;
    if (dx * dx + dy * dy <= radius * radius) return true;
    const spot = this.pickFreeSpot(x, y, radius);
    if (spot) this.walkTo(villager, errand, spot.x, spot.y);
    return false;
  }

  /** Stroll for one step: walk on, stand still for a while, or set off again. */
  private strollAbout(villager: MutableVillager, errand: Errand): Exertion {
    if (errand.path) {
      const arrived = this.walk(villager, errand);
      if (arrived) errand.pauseSteps = this.pickPauseSteps(this.settings.strollMinPauseSeconds);
    } else if (errand.pauseSteps > 0) {
      errand.pauseSteps -= 1;
    } else {
      this.stroll(villager, errand);
    }
    return 'awake';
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
    const whenStarving = villager.starving ? this.needs.starvingSpeedFactor : 1;
    return this.settings.walkSpeed * whenStarving * this.trails.speedFactorAt(villager.x, villager.y);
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
