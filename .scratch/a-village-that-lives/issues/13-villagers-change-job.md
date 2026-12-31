# 13: Villagers change Job as the village needs

**What to build:** Two rules the user decided after the review of the milestone.

1. **Villagers change work according to need.** A Villager no longer keeps its Job for good. Each one moves between woodcutter, gatherer, and Laborer as the situation of the People changes. Whatever it takes up, it stays with it for at least one Day; being a Laborer counts as work under this rule.
2. **The first gatherer's hut is free too when Wood is lacking**, under the same conditions as the first woodcutter's hut (ticket 10).

Rule 1 replaces the fixed share of Villagers per hut type (`workerShare`), which was never in the spec: how many work in the huts and how many haul and build now follows from need. It changes user story 41 and the "keeps it" in the spec and in `docs/game-design.md`. Rule 2 is the option chosen for ticket 11.

Read first: `../spec.md` (sections "Jobs and logistics", "Construction", user stories 24, 25, 29, 37 to 43, 47), `GLOSSARY.md`, ADR 0003, the comments of tickets 07, 08, 10 and 11.

**Blocked by:** 10

**Status:** ready-for-agent

- [x] When one shortage eases and another grows, Villagers move to the work that answers it, both between huts and between a hut and Laborer (tested).
- [x] Nobody changes work before one Day in the same work, Laborers included; the length comes from the settings (tested).
- [x] Goods piling up in the huts, or Building Sites waiting for hauling and building, count as a need for Laborers: hauling and building never stop for lack of hands while others gather (tested).
- [x] A change never loses a Resource: a Villager finishes or puts down what it carries (tested).
- [x] The village does not swing: in a steady village, most Villagers do not change work every Day (tested).
- [x] `workerShare` is gone, and a People of fewer than 5 Villagers can have a woodcutter's hut (tested).
- [x] No new hut of a type starts while one is under construction or has free Job places, as before.
- [x] The first gatherer's hut is free when Wood is lacking; only the first (tested). With no Wood and a Foraging Zone that has bushes but no trees, the village stops starving (tested).
- [x] The whole-village and determinism tests of ticket 10 still pass on their seeds, and nobody starves in 30 Days on seeds 1 to 24. (One assertion of the whole-village test had to change: see "Tests that changed". The tests run 30 Days on six of the seeds; all 24 were measured by a script.)
- [x] The recovery table of ticket 11 is measured again and written there.
- [x] The spec, `docs/game-design.md` and, if a definition changes, `GLOSSARY.md` say the new rules.

## Comments

Implementation notes (ticket 13):

- **The rule.** `workChoice.ts`, once per step, by day only. What is gathered already comes first: when at least half of the Laborers it takes are missing (one for every 3 units that wait to be carried, one for each Building Site ready to be built), workers leave their huts, those of the farthest hut first, and no Laborer takes a Job. Otherwise Laborers take free places where Wood or food is short, and a worker goes over to the other hut type when that is needed more by at least half of all that is wanted. Goods waiting in the huts do not count as short.
- **One Day** is `jobs.daysInSameWork` Days of the clock, counted from the change. Who has never changed is free at any time, also after many Days as a Laborer.
- **Somebody always stays.** The last Laborer never takes a Job. The last woodcutter and the last gatherer stay too, as soon as there are 4 Villagers. Without this whole groups left at once and came back a few Days later.
- **A hut on trial.** Beyond the ticket: for a Day after a hut is finished no other of its type is started (`construction.daysBetweenHuts`). Without `workerShare` a shortage made the People build 7 to 9 huts in ten Days, since each new hut takes Wood itself, and Homes came on Day 4 to 7. Now it is 3 or 4 huts, and the Homes come as early as before. A hut is not started either when nobody would leave its work for it.
- **How short.** A shortage of Wood is at most 1, however much the Building Sites want; hungry Villagers count against the Berries at the Camp, so food can go above 1. Before, many Homes waiting for Wood made a second woodcutter's hut more urgent than food for a People that was starving.
- **Values changed.** `workerShare` is gone. New: `jobs.daysInSameWork` 1, `jobs.worthChanging` 0.5, `jobs.unitsPerLaborer` 3, `construction.daysBetweenHuts` 1. The gatherer's hut has 4 Job places instead of 2: a People without Wood only ever gets the one free hut, and two gatherers never ended the starving on 9 of 24 seeds. With 4 all of them stop starving, 2 to 8 Days after the Zone is painted.
- **Changing with something in hand.** `Work` remembers which hut a unit was gathered for, and the Villager brings it there first, with the activity `work`, also as a Laborer. A tree or bush it was still walking to or working at is free for others.
- **How often they change.** Default settings, 10 Villagers, seeds 1 to 24: about 13 changes in the whole village over the first ten Days, most on Days 3 and 4. From Day 11 to 30 there is not a single change on 22 of the 24 seeds, and one on the other two.
- **Ten and thirty Days, against before.** Zones as in `tests/village.test.ts`, seeds 1 to 24, averages. Nobody starved, before or after; seeds 25 to 40 neither.

  | | Before | After |
  | --- | --- | --- |
  | Homes for all | Day 2 or 3 | Day 2 or 3 |
  | Day 10: Wood / Berries at the Camp | 35 / 55 | 44 / 65 |
  | Day 10: units waiting in the huts | 43 | 13 |
  | Day 30: Wood / Berries at the Camp | 141 / 168 | 149 / 192 |
  | Day 30: units waiting in the huts | 145 | 4 |
  | Fewest Berries after Day 5, average (worst seed) | 22 (5) | 24 (6) |

- **Recovery** from starvation: the table is in ticket 11.
- **Step time, 300 Villagers.** No different from before: 0.15 ms on average with the default settings, 0.15 to 0.24 ms with 3000 Wood and huts of 10 places, 2 to 4 ms with those 150 m away, where single steps still reach 20 to 24 ms (ticket 12).
- **Tests that changed.** `village.test.ts` no longer asks that every Job place is taken, but that each hut type has workers and that Trails lead to the huts in use. The test that Jobs are kept now covers one Day. The test on the share of Laborers is replaced by those in `changingWork.test.ts`. Where a test watches one worker or one hut, `daysInSameWork` or `daysBetweenHuts` keeps the others out.
- **How it was checked in the browser.** The production build in headless Chrome with the real brush, seed 1, at 4x for six and a half Days: no console errors, 59 frames per second (slowest frame 33 ms), Homes for all on Day 2, huts, Trails and stores as expected. The same build with the state readable from the page, seed 4, seven Days: 2 woodcutters on Day 1, 4 on Day 3, 1 on Day 6, and gatherers from none to 2 on Day 4 and 4 on Day 7. No human has played it yet. **All Villagers look alike whatever their work:** a Player sees a change only by what they carry and where they go.
- **For milestone 2.** A new hut type needs an entry in `resourceOf` (`shortages.ts`) and its shortage in `Shortages`; `WorkChoice` then takes it in. With more hut types, "the last one stays" asks for more Villagers: one for each kind of work. A gatherer whose bushes are all empty stays idle at its hut until it is needed elsewhere.
