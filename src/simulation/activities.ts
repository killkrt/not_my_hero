import type { Errand, MutableVillager } from './villagers';
import type { VillagerActivity } from './state';

/** What a step did to a Villager's body. `passNeeds` turns it into a change of tiredness. */
export type Exertion = 'awake' | 'working' | 'restingAtCamp' | 'restingAtHome';

/**
 * Something a Villager can choose to do (ADR 0003). At every step each
 * Villager asks all its activities how urgent they are and does the most
 * urgent one, so an activity never decides for another.
 *
 * To add one: give it a name in `VillagerActivity`, write its `Activity`, and
 * list it where `createWorld` settles the Villagers.
 */
export interface Activity {
  readonly name: VillagerActivity;
  /**
   * How much this Villager wants to do this now. 0 or less means not at all.
   *
   * The scale is that of the Needs, from 0 to 1: a pressing Need scores its
   * own level, so never less than its threshold in the settings. The night
   * lifts resting above that scale (`nightRestUrge`). An activity
   * that must give way to a hungry or a tired Villager scores below both
   * thresholds.
   */
  urgency(villager: MutableVillager): number;
  /**
   * Do this for one step, and tell how it wore the Villager out. When the Villager has just turned to this activity,
   * the errand has no route: one left over from another activity is dropped.
   */
  act(villager: MutableVillager, errand: Errand): Exertion;
  /**
   * The Villager has just turned from this activity to another. An activity
   * that keeps something for the Villager (a claimed trip, a place at work)
   * lets go of it here, or keeps it on purpose for when the Villager is back.
   */
  interrupted?(villager: MutableVillager): void;
}

/** The most urgent activity for a Villager, or `idle` when none matters now. On a tie the first one wins. */
export function mostUrgent(activities: readonly Activity[], idle: Activity, villager: MutableVillager): Activity {
  let best = idle;
  let bestUrgency = 0;
  for (const activity of activities) {
    const urgency = activity.urgency(villager);
    if (urgency > bestUrgency) {
      best = activity;
      bestUrgency = urgency;
    }
  }
  return best;
}
