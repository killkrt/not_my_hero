# 07: Woodcutter's hut

**What to build:** When the People is short of Wood and the Player has painted a Foraging Zone, Villagers start a woodcutter's hut there, near trees. Once it stands, Villagers take up its Job places on their own and keep them. Woodcutters fell trees near the hut and bring the Wood to it; Laborers carry it from the hut to the Camp. Felled trees disappear and grow back slowly. The Player sees the Camp's Wood rise without having given any order.

This ticket introduces shortage-driven construction and Jobs, which ticket 08 reuses.

Read first: `../spec.md` (sections "Construction", "Jobs and logistics", "Starting values", user stories 24, 26, 27, 29, 35 to 37, 40 to 43), `GLOSSARY.md`, ADR 0003.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] With a Foraging Zone painted and a Wood shortage, a woodcutter's hut is built, gets workers, and the Camp's Wood rises over the following Days (tested).
- [ ] With no Foraging Zone, no hut is ever started (tested).
- [ ] No new woodcutter's hut starts while one is under construction or has free Job places (tested).
- [ ] The Wood shortage is measured from the Camp's stock and the Wood that Building Sites still need; the thresholds come from the settings.
- [ ] The hut's spot is scored like any Building, with closeness to trees counting in its favour.
- [ ] The hut offers the number of Job places in the settings. A Villager without a Job takes a free place and keeps it; the state exposes each Villager's Job (tested).
- [ ] Villagers without a Job remain Laborers, so hauling and building continue (tested).
- [ ] A woodcutter fells the nearest tree within the hut's work radius and carries one unit of Wood to the hut; the tree is gone from the state (tested).
- [ ] Felled trees grow back after the time in the settings (tested).
- [ ] Laborers carry Wood from the hut to the Camp (tested).
- [ ] Working is an activity in the urgency scoring: workers still eat, rest, and go Home at night, and are back at work in the morning (tested).
- [ ] Working makes a Villager tired faster than idling.
- [ ] The hut is drawn as its own placeholder shape; felling and carrying are visible.
