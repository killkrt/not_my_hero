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

- [ ] The option is chosen with the user.
- [ ] The table above is measured again after the change.
