# 07: Woodcutter's hut

**What to build:** When the People is short of Wood and the Player has painted a Foraging Zone, Villagers start a woodcutter's hut there, near trees. Once it stands, Villagers take up its Job places on their own and keep them. Woodcutters fell trees near the hut and bring the Wood to it; Laborers carry it from the hut to the Camp. Felled trees disappear and grow back slowly. The Player sees the Camp's Wood rise without having given any order.

This ticket introduces shortage-driven construction and Jobs, which ticket 08 reuses.

Read first: `../spec.md` (sections "Construction", "Jobs and logistics", "Starting values", user stories 24, 26, 27, 29, 35 to 37, 40 to 43), `GLOSSARY.md`, ADR 0003.

**Blocked by:** 06

**Status:** ready-for-agent

- [x] With a Foraging Zone painted and a Wood shortage, a woodcutter's hut is built, gets workers, and the Camp's Wood rises over the following Days (tested).
- [x] With no Foraging Zone, no hut is ever started (tested).
- [x] No new woodcutter's hut starts while one is under construction or has free Job places (tested).
- [x] The Wood shortage is measured from the Camp's stock and the Wood that Building Sites still need; the thresholds come from the settings.
- [x] The hut's spot is scored like any Building, with closeness to trees counting in its favour.
- [x] The hut offers the number of Job places in the settings. A Villager without a Job takes a free place and keeps it; the state exposes each Villager's Job (tested).
- [x] Villagers without a Job remain Laborers, so hauling and building continue (tested).
- [x] A woodcutter fells the nearest tree within the hut's work radius and carries one unit of Wood to the hut; the tree is gone from the state (tested).
- [x] Felled trees grow back after the time in the settings (tested).
- [x] Laborers carry Wood from the hut to the Camp (tested).
- [x] Working is an activity in the urgency scoring: workers still eat, rest, and go Home at night, and are back at work in the morning (tested).
- [x] Working makes a Villager tired faster than idling.
- [x] The hut is drawn as its own placeholder shape; felling and carrying are visible.

## Comments

Implementation notes (ticket 07):

- **How the untested modules were checked.** The production build was driven in headless Chrome with the real brush, seeds 3 and 4, at 4x and 1x: no console errors, 60 frames per second (slowest frame 33 ms). Seen in screenshots: the hut's Building Site and the finished hut, the logs waiting in it, Laborers carrying logs, a Trail from the hut to the Camp, and the Camp's Wood going up in the status display. A throwaway page showed a woodcutter swinging its axe, the tree falling over and the Wood in its hands, and compared the trees drawn with the trees in the state over 1500 frames, 39 of them with one tree gone and another one back: always the same. No human has played it by hand yet.
- **Coordinator's decision: huts get their Wood before Homes.** While the People is short of Wood, the Building Site of a woodcutter's hut gets Wood, and builders, before any Home, also when the Homes were started first (tested). `Shortages.mostPressingSite` holds the rule, and `Haul` and `Build` both use it. Which site a unit of Wood goes to is settled when it leaves the Camp, so units already claimed for a Home go to the hut too. When there is no shortage, the oldest site comes first, as before.
- **A dead end that remains.** Wood already delivered to a Home is not taken back. If all the Wood is used up on Homes before a Foraging Zone is painted, no hut can ever be built. With the default settings it does not happen (three Homes take 30 of the 40 Wood, the hut 8), but a People that starts with more than 12 Villagers, or with less Wood, can get there. **Ticket 08 can too:** a gatherer's hut built with the last 8 Wood, before any woodcutter's hut stands, leaves the People without Wood for good. It should let the woodcutter's hut go first when there is not Wood enough for both.
- **Shortage.** `shortages.ts`: how much is missing of what is wanted, as a share of it, measured once per step. For Wood: the Camp's stock, less what the Building Sites still need, against `shortages.woodWanted` (20). Wood in somebody's hands counts as there. Wood waiting in a hut does not count, as the ticket asks. With the default 40 Wood, a Foraging Zone alone starts nothing: the shortage comes with the first Homes.
- **Who takes a Job.** At most a share of the Villagers has its Job in huts of one type: `workerShare` in the settings of the hut, 0.2 by default, so 2 of 10. This is beyond the ticket. Without a limit a lasting shortage turns every Villager into a woodcutter and nobody carries or builds; with a single limit for all Jobs, the woodcutters take all the places before the gatherers come. No hut is started when nobody would work there, so 10 Villagers get one woodcutter's hut. With fewer than 5 Villagers the share comes to nobody, and no hut is started.
- **A hut needs trees.** No hut is started where its workers could walk to fewer than `plantsNeeded` (12) trees within the work radius (30 m). Otherwise a hut on a meadow uses up the last Wood and brings nothing. A Foraging Zone far from any wood therefore stays empty.
- **Trees that cannot be reached.** `plantsInReach` (`harvest.ts`) keeps only the plants that can be walked to without leaving the work radius. Each hut works that list out once, the nearest first, so nobody searches for a way to an island and no step looks at every tree. "Nearest" is measured from the hut.
- **Trees.** `woods.ts`. A felled tree is back in the same place after `plants.treeRegrowSeconds` (960 s, four Days). If a Building stands there by then, the tree is gone for good. `state.trees` is another list each time a tree goes or comes back, and the Renderer relies on that.
- **Adding the gatherer's hut (ticket 08).** (1) Name it in `BuildingType`; `HutType` follows. (2) Give it `HutSettings` in `BuildingsSettings`; bushes are far sparser than trees, about one within 30 m, so it needs a larger `workRadius` and a small `plantsNeeded` and `plantsWanted`. (3) Add its Zone Type in `zoneTypeFor`. (4) Write a `Harvest` for the berry bushes (`Woods` is the example) and add it to `harvests` in `world.ts`. (5) Measure the food shortage in `Shortages.advance`, on the same scale as Wood, and add the type to `hutTypes` in `huts.ts`. (6) Draw it in `shapes`. Site choice, Jobs, work, hauling to the Camp and the order of the Building Sites then work as they are. The compiler points out most of what is missing, but not `hutTypes`.
- **Hauling order.** Wood for the Building Sites comes before what waits in the huts, and the hut where most is waiting comes first. Ticket 08 may want Berries first when Villagers are starving.
- **Work.** The activity `work` includes the walk. What a Villager is in the middle of (its tree, how far it is felled, the Wood in its hands) is kept while it eats or sleeps. A Laborer that takes a Job with something in its hands delivers it first. Villagers with a Job neither carry for others nor build, even when they have no tree left; they are idle then.
- **Tiredness.** Doing a Job, carrying and building, the walk included, make tiredness rise `needs.workingTirednessFactor` (1.5) times as fast.
- **State.** `villager.job` (the id of a hut, or null), `building.jobPlaces`, the activity `work`, the Building type `woodcuttersHut`.
- **What to expect with the default settings.** 10 Villagers with both Zones painted at the start: Homes for all by Day 2 or 3, and the Camp's Wood up by about 6 a Day after that. The starting Berries run out around Day 5.
- **Step time.** 300 Villagers on the 1024 x 1024 map over 4 Days, both Zones painted: 0.1 to 0.2 ms on average, worst step 13 ms (the very first one, with a Building of each type started in it), no other above 9 ms.
