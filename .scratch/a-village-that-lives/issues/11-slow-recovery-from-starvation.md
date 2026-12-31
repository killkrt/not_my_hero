# 11: A starving village takes very long to recover

**What to build:** A decision, then a small change: how fast a People that is starving from top to bottom should get back on its feet once the Player zones for food.

Read first: `../spec.md` (sections "Villager decisions", "Construction", user stories 46 and 47), the comments of ticket 10.

**Blocked by:** none

**Status:** needs-triage

A village always recovers: no trial of ticket 10 stayed stuck. But it can take most of a month when every Villager is already starving and the Camp has neither Wood nor Berries. Days until nobody starves any more, eleven seeds, with a Foraging Zone of 90 m around the Camp painted late:

| Camp at the start | Foraging Zone painted after | Days to recover |
| --- | --- | --- |
| 40 Wood, 40 Berries (default) | 5 Days | 0 on nine seeds, 5 on two |
| 30 Wood, no Berries | 4 Days | 6 to 25 |
| nothing | 4 Days | 8 to 30 |
| 40 Wood, 40 Berries, 20 Villagers | 5 Days | 7 to 26 |

Why: a starving Villager does everything at half speed. With huts 80 m or more from the Camp, the walk there and back eats up most of the daylight. The gatherer's hut needs 8 Wood, and each unit is felled, carried to the hut, to the Camp and to the Building Site. The first food then only brings the first few back to normal speed.

A Player who zones both types at the start never sees this: nobody starved in 30 Days on 24 seeds.

Options to weigh:

- Leave it: a serious mistake has a serious cost, and the village does come back.
- Let the first gatherer's hut be free too, like the first woodcutter's hut. It would cut out the wait for the 8 Wood, the longest part on most seeds.
- Let gatherers eat what they have picked, at their hut, so that the ones who bring the food recover first.
- Raise the starving speed (now half; the spec fixes it).

- [x] The option is chosen with the user.
- [x] The table above is measured again after the change.

## Comments

**User's decision: the first gatherer's hut is free too when Wood is lacking.** Built in ticket 13, together with Villagers that change work as the village needs.

Days until nobody starves any more, seeds 1 to 24. The Foraging Zone of 90 m around the Camp is painted late, and a Housing Zone of 22 m, 25 m east of the Camp, at the same moment. "Before" is the milestone just before ticket 13, measured again in the same way, because the seeds and Zones of the first table were not written down.

| Camp at the start | Zones painted after | Before: range (average) | After: range (average) |
| --- | --- | --- | --- |
| 40 Wood, 40 Berries (default) | 5 Days | 0 to 9 (4.7) | 0 on every seed |
| 30 Wood, no Berries | 4 Days | 4 to 15 (9.5) | 2 to 9 (4.6) |
| nothing | 4 Days | 7 to 27 (17.1) | 1 to 9 (3.7) |
| 40 Wood, 40 Berries, 20 Villagers | 5 Days | 6 to 19 (12.6) | 3 to 11 (6.6) |

The free hut is only part of it. Food now comes before Wood when both are missing and Villagers are hungry, a gatherer's hut has 4 Job places instead of 2, and workers carry when goods wait.
