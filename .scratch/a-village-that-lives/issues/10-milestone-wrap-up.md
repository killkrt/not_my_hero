# 10: Milestone wrap-up

**What to build:** Proof that the milestone's promise holds end to end: starting from a fresh map, the Player only paints one Housing Zone and one Foraging Zone, and the village lives on its own for many Days. This ticket adds the whole-village test, measures the simulation at the target scale, tunes the starting values by playing, and closes the milestone in git.

Read first: `../spec.md` (sections "Solution", "Testing Decisions", "Further Notes"), `docs/game-design.md` (milestone list), `CLAUDE.md` (git rules).

**Blocked by:** 08, 09

**Status:** ready-for-agent

- [x] A whole-village test, through the Simulation interface only: from a fresh world with one Housing Zone and one Foraging Zone painted, after ten Days there are Homes for every Villager, both huts are staffed, the Camp holds Wood and Berries, no Villager is starving, and Trails link the Camp to the huts.
- [x] The same test passes on several seeds.
- [x] A determinism test: the same seed and the same Interventions at the same steps give an identical state after ten Days.
- [x] A scale measurement: a world created with 300 Villagers through the settings is stepped for a Day at 4x, and the time per step is written down in the ticket's comments, with a note on whether it fits a smooth frame.
- [x] Any performance problem found is either fixed or recorded as a new ticket; it is not left silent.
- [ ] A manual playthrough in the browser of at least five Days at mixed speeds, checking every user story in the spec; anything that fails is fixed or recorded.
- [x] Starting values are adjusted so that an untouched village with sensible Zones neither starves nor stalls; the final values are updated in the spec's table.
- [x] `docs/game-design.md` is updated where this milestone changed a decision.
- [x] All tests pass and the game builds.
- [ ] The milestone branch ends with a commit, as the project rules require.

## Comments

Implementation notes (ticket 10):

- **Two boxes left open.** The playthrough was done by a driven browser, not by a person: see "User stories" for what is left to judge. The closing commit on the milestone branch belongs to whoever merges this ticket's branch.
- **User's decision: the first woodcutter's hut is free when Wood is lacking.** While no woodcutter's hut stands, its Building Site costs nothing once the Wood at the Camp and in the hands of the Laborers is less than it still needs (`Huts.freeTheFirstWoodcuttersHut`). A site that already has some Wood is finished with that; units still on their way to it go to another site, or back to the Camp. Wood in hand counts, so a site is not freed while its last units are being carried. The rule of ticket 08 that kept the last Wood for the woodcutter's hut is gone. Tested: all the Wood used by Homes, a site caught halfway, the second hut not free, a wood zoned only after everybody starves, a Foraging Zone with bushes and no trees.
- **What stays possible.** With no trees zoned and all the Wood used up, no gatherer's hut can rise either: the People waits until the Player zones a wood. With 10 Villagers the three Homes leave 10 Wood, enough for one gatherer's hut, and that one fed the village for 20 Days on all 11 seeds tried.
- **Values changed.** `villagers.walkSpeed` 1.4 to 1.8 m/s; closeness to the Camp (`site.nearCamp`) 1 to 2 for the woodcutter's hut and 2 to 4 for the gatherer's. Carrying one unit at a time is what limits a village. Before, the Berries of some seeds only just kept up, and seed 10 starved from Day 23 on. The spec's table also gained the values that earlier tickets chose, hunger included.
- **Ten Days, one Housing and one Foraging Zone.** Seeds 1 to 40, Zones chosen as in `tests/village.test.ts`: on every seed Homes for all on Day 2 or 3, woodcutters from Day 1, gatherers from Day 3 or 4, nobody ever starving, Trails from the Camp to all three huts. Seeds 1 to 24 went on to Day 30: nobody starved. At the Camp after ten Days, for the seeds in the test:

  | Seed | 1 | 2 | 3 | 5 | 7 | 8 | 10 | 15 | 19 | 23 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Wood | 18 | 22 | 68 | 63 | 11 | 49 | 19 | 23 | 22 | 19 |
  | Berries | 25 | 50 | 91 | 76 | 15 | 102 | 32 | 67 | 42 | 25 |

- **What "a Trail links" means in the test.** A Trail may be interrupted for up to 5 m: on long routes the thinnest spots drop below the threshold for a while and come back.
- **Where to zone.** On seeds 2, 7, 15 and 19 the nearest wood is 80 to 100 m from the Camp. A Zone of 60 m radius centred 30 m from the Camp has no spot with 12 trees in reach on seeds 2 and 7, so no woodcutter's hut rises and nothing tells the Player why (that comes with milestone 4). The Zone has to reach the wood.
- **Step time, 300 Villagers, 1024 x 1024 map** (Apple M4, Node, seeds 1 and 3). At 4x and 60 frames per second a frame has less than one step on average, so a step must stay well under 16 ms.

  | Case | Average | Worst step | Worst at nightfall | Steps above 16 ms |
  | --- | --- | --- | --- | --- |
  | Default settings, Zones beside the Camp, one Day | 0.16 ms | 11 ms (the very first) | 5 ms | none |
  | 3000 Wood, 12 huts with 120 workers or more, beside the Camp, 6 Days | 0.3 to 0.4 ms | 14 ms | 10 ms | none |
  | The same, Zones 150 m away | 1.6 to 2.2 ms | 25 ms | 23 ms | 1 and 10 of 14 400 |
  | The same, Zones 300 m away | 1.9 to 2.0 ms | 38 ms | 27 ms | 66 and 103 of 14 400 |

  The nightfall steps of ticket 09 (260 ms at 150 m, 2.2 s at 400 m) are gone. In the far cases cheap, quick huts of 10 places stand in for many huts, but only up to 5 of them stood by the end. What is left are single long searches: ticket 12.
- **Frame rate, 300 Villagers** (production build with only `startingCount` changed, headless Chrome on the graphics card, 1920 x 1080). 60 frames per second at 1x, 2x and 4x, at three nightfalls and on Day 4, with Zones beside the Camp and 150 m away. One frame of 33 ms in all, at 1x. Zones 300 m away were not looked at in the browser.
- **Slow recovery.** A village where everybody already starves and the stores are empty always comes back, but in 8 to 30 Days: ticket 11.
- **Tests.** Every test has 60 s before it counts as stuck, and the Camp footprint test no longer calls `expect` a million times. The whole suite takes about 15 s. Site choice is tested by switching one preference off at a time, in `tests/siteChoice.test.ts`.

User stories, checked in headless Chrome with synthetic mouse and keyboard, on the production build (seeds 2 and 7, eight Days at 1x, 2x and 4x, starting in Italian and switched to English on Day 3) and on the same build with the state readable from the page (seed 3, seven Days; seed 5, starting with no food and no Wood). No console errors. The playthroughs ran before the last fix to `haul.ts` (units on their way to a hut that has become free); the ten-Day results of 40 seeds are the same with and without it, and the final build was loaded again in both languages.

- **Seen in the browser:** 1 to 5, 7 to 25, 28, 31, 33 to 35, 37 to 46, 49, 53 to 59, 62 to 65.
- **Checked by automated tests only:** 6, 26, 27, 29, 30, 32, 36, 47, 48, 50 to 52, 60, 61, 66 to 68, 70.
- **By reading the code:** 69.
- **Failed:** none.
- **Only a person can judge:** whether the terrain and the village look organic (8, 28), Zone colours and tints are clear (18), the Trails stand out enough under a Zone tint (58), figures and loads can be told apart from the usual height (12, 34), the light tells the time at a glance (54), the camera and the brush feel right (7, 13, 14), individual behaviour looks sensible (51), the new walking speed looks natural, and whether watching is fun. The sun makes a large white glare on the water when the camera looks towards it.
