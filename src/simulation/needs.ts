import type { Activity, Exertion } from './activities';
import type { Homes } from './homes';
import type { NeedSettings } from './settings';
import type { Building, Clock, Villager } from './state';
import { takeResource } from './stock';
import type { Errand, MutableVillager, Walker } from './villagers';

/** Change the Needs of a Villager for one step spent at some exertion: it gets hungrier, and more or less tired. */
export function passNeeds(
  villager: MutableVillager,
  exertion: Exertion,
  settings: NeedSettings,
  stepSeconds: number,
): void {
  setHunger(villager, villager.hunger + settings.hungerPerSecond * stepSeconds);
  villager.tiredness = clampLevel(villager.tiredness + tirednessPerSecond(exertion, settings) * stepSeconds);
}

function tirednessPerSecond(exertion: Exertion, settings: NeedSettings): number {
  switch (exertion) {
    case 'awake':
      return settings.tirednessPerSecond;
    case 'working':
      return settings.tirednessPerSecond * settings.workingTirednessFactor;
    case 'restingAtCamp':
      return -settings.restAtCampPerSecond;
    case 'restingAtHome':
      return -settings.restAtHomePerSecond;
  }
}

/** How fast a Villager does things now, as a share of its normal speed: a starving one is slow at everything. */
export function paceOf(villager: Villager, settings: NeedSettings): number {
  return villager.starving ? settings.starvingSpeedFactor : 1;
}

/** A Need has a level from 0 to 1. */
function clampLevel(level: number): number {
  return Math.min(Math.max(level, 0), 1);
}

/** Set the hunger, within its limits. At its highest, and only then, the Villager is starving. */
function setHunger(villager: MutableVillager, hunger: number): void {
  villager.hunger = clampLevel(hunger);
  villager.starving = villager.hunger >= 1;
}

/** A hungry Villager walks to the Camp and eats one unit of Berries from its stock. */
export class Eat implements Activity {
  readonly name = 'eat';

  constructor(
    private readonly settings: NeedSettings,
    private readonly camp: Building,
    private readonly walker: Walker,
  ) {}

  urgency(villager: MutableVillager): number {
    // With nothing to eat there, a hungry Villager gets on with something else.
    if (villager.hunger < this.settings.hungryAt || this.camp.resources.berries < 1) return 0;
    return villager.hunger;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    if (this.walker.goBeside(villager, errand, this.camp) && takeResource(this.camp, 'berries')) {
      setHunger(villager, villager.hunger - this.settings.hungerPerBerry);
    }
    return 'awake';
  }
}

/**
 * A tired Villager walks to its Home and rests there until it is rested. At
 * night every Villager does, tired or not, and gets up in the morning. Those
 * without a Home rest at the Camp, which takes longer.
 */
export class Rest implements Activity {
  readonly name = 'rest';
  /** The ids of the Villagers that got tired by day and are not rested yet. */
  private readonly recovering = new Set<number>();

  constructor(
    private readonly settings: NeedSettings,
    private readonly camp: Building,
    private readonly walker: Walker,
    private readonly clock: Clock,
    private readonly homes: Homes,
  ) {}

  /** Also keeps note of who is recovering, so it must be asked at every step, as `mostUrgent` does. */
  urgency(villager: MutableVillager): number {
    const { tiredAt, restedAt, nightRestUrge } = this.settings;
    if (this.clock.isNight) {
      // Start the morning afresh, so that only those still tired by then sleep on.
      this.recovering.delete(villager.id);
      return villager.tiredness + nightRestUrge;
    }
    if (villager.tiredness >= tiredAt) this.recovering.add(villager.id);
    else if (villager.tiredness <= restedAt) this.recovering.delete(villager.id);
    // While it recovers, resting stays as urgent as when it began: otherwise the
    // Villager would get up as soon as it dropped just below the threshold.
    return this.recovering.has(villager.id) ? Math.max(villager.tiredness, tiredAt) : 0;
  }

  act(villager: MutableVillager, errand: Errand): Exertion {
    const home = this.homes.homeOf(villager);
    if (!this.walker.goBeside(villager, errand, home ?? this.camp)) return 'awake';
    return home ? 'restingAtHome' : 'restingAtCamp';
  }
}
