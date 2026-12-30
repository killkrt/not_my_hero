# 08: Gatherer's hut

**What to build:** When the People is short of food and the Player has painted a Foraging Zone, Villagers start a gatherer's hut there, near berry bushes. Gatherers pick Berries from bushes near the hut and bring them to it; Laborers carry them to the Camp, where hungry Villagers eat them. Picked bushes empty and refill over time. With this ticket the village can feed itself for good: the starting Berries are no longer the only food.

Read first: `../spec.md` (sections "Construction", "Jobs and logistics", "Starting values", user stories 25, 29, 35 to 37, 43, 46, 47), `GLOSSARY.md`, ADR 0003.

**Blocked by:** 07

**Status:** ready-for-agent

- [x] With a Foraging Zone painted and a food shortage, a gatherer's hut is built, gets workers, and the Camp's Berries rise over the following Days (tested).
- [x] No new gatherer's hut starts while one is under construction or has free Job places (tested).
- [x] The food shortage is measured from the Camp's Berries per Villager; the threshold comes from the settings.
- [x] When Wood and food are both short, the more urgent shortage is answered first, and both huts are eventually built in the same Foraging Zone (tested).
- [x] The hut's spot is scored with closeness to berry bushes counting in its favour.
- [x] A gatherer picks from the nearest bush with Berries within the hut's work radius and carries one unit to the hut; the bush holds less (tested).
- [x] An empty bush refills after the time in the settings; an empty bush looks different from a full one (tested for the state).
- [x] Laborers carry Berries from the hut to the Camp (tested).
- [x] Starting from a Camp with no Berries and a Foraging Zone painted, starving Villagers still build the hut, food arrives, and they stop starving (tested).
- [x] The hut is drawn as its own placeholder shape.

## Comments

Implementation notes (ticket 08):

- **How the untested modules were checked.** The production build was driven in headless Chromium with the real brush, seed 8, at 4x for eight Days, with the Italian text only: no console errors, 60 frames per second (slowest frame 35 ms). Seen in screenshots: the Building Site, both gatherer's huts and the woodcutter's hut standing, Villagers carrying Berries, emptied bushes, Trails from the huts to the bushes; the status display went from 20 Berries at the Camp on Day 4 to 60 on Day 9. A throwaway page showed close up gatherers bending over a bush, Berries in their hands, and the same bush empty and full again. No human has played it by hand yet.
- **Coordinator's decision: the last Wood goes into a woodcutter's hut.** The more urgent shortage is answered first, with one exception. When the People is short of food, no woodcutter's hut stands, and the Wood at the Camp is less than what both huts still need, the woodcutter's hut comes first, both when it is started and when the Building Sites get their Wood (tested). Otherwise the last Wood would go into a gatherer's hut and nothing could ever be built again; Villagers never die in this milestone, so food can wait. `Shortages.isOnLastWood` holds the rule. It also holds when `woodWanted` is so low that Wood is not short yet.
- **What follows from it: a Foraging Zone without trees feeds nobody when Wood is low.** When there is no spot for a woodcutter's hut, the Wood is kept until the Player paints a Zone that has one, and no gatherer's hut rises (tested). With the default settings three Homes leave 10 of the 40 Wood, so this happens whenever the Homes come first and the Foraging Zone has fewer than 12 trees in reach: seeds 2, 7 and 19 with 60 m around the Camp. All Villagers starve until the Zone reaches a wood. Nothing tells the Player why. **Ticket 10 has to paint its Foraging Zone where there are both trees and bushes.**
- **The dead end of ticket 07 is still there.** Homes take Wood without regard to the huts when no woodcutter's hut has a spot, and can use up the last of it.
- **Food shortage.** The Berries at the Camp against `shortages.berriesWantedPerVillager` (3) for each Villager. Berries waiting in a hut or in somebody's hands do not count.
- **Default settings changed or chosen by measuring.** Two gatherers cannot feed ten Villagers when the bushes are far from the Camp. So: `needs.hungerPerSecond` went from 1/480 to 1/720 (**a value of ticket 05**: a unit of Berries now lasts a Day and a half instead of one); the gatherer's hut has a `workerShare` of 0.4, room for two huts among 10 Villagers, where the second one rises only when the first is not enough; 12 Berries on a bush, full again two Days after it was emptied; a `workRadius` of 50 m, and 3 bushes needed within it.
- **Enough Laborers.** 2 woodcutters and up to 4 gatherers leave 4 Laborers of 10. Carrying is what limits the village then: on some seeds goods pile up in the huts by Day 10.
- **Hauling order.** Of what waits in the huts, Laborers now take first what the People is shortest of, and where most is waiting among equals (tested). It used to be only where most is waiting, and starving Villagers carried Wood. Wood for the Building Sites still comes before both.
- **Bushes.** `bushes.ts`, a `Harvest` like `Woods`. A bush holds several Berries and does not refill until it is empty; then it is full again all at once. `Harvest.isReady` became `unitsOn`, and several gatherers can work at one bush, as long as there is a unit for each. Bushes that cannot be walked to within the work radius are left alone (tested).
- **State.** `berryBush.berries` (0 for an empty bush), and `state.berryBushes` is another list each time the Berries on one of them change, like `state.trees`. The Building type `gatherersHut`.
- **`hutTypes`** in `huts.ts` now comes from a record over `HutType`, so the compiler flags a missing type.
- **Tests of ticket 07 that changed.** Two of them now have food enough, so that a gatherer's hut takes neither the Wood nor the workers they count.
- **What to expect with the default settings.** Both Zones painted beside the Camp at the start (60 m and 22 m), ten Days, seeds 1, 3, 4, 5, 6, 8, 10, 13, 16: Homes for all by Day 2 or 3, the woodcutter's hut on Day 1, the first gatherer's hut on Day 4 or 5, nobody ever starving, 11 to 55 Wood and 14 to 72 Berries at the Camp at the end. Seed 15 has only a few trees in its Zone: its huts come on Day 5 and 8, and one Villager is starving at the end.
- **Starting from nothing.** With no Berries at all and the Zone painted only when all ten are starving (Day 4), the last of them stops starving 3 to 8 Days later on most seeds, and about 13 on seeds 1 and 12, where the bushes are far away.
- **Step time.** 300 Villagers on the 1024 x 1024 map over 4 Days, both Zones painted (100 m and 45 m): 0.14 to 0.18 ms on average, worst step 13 ms (the very first one).
