# 13: Villagers change Job as the village needs

**What to build:** Two rules the user decided after the review of the milestone.

1. **Villagers change work according to need.** A Villager no longer keeps its Job for good. Each one moves between woodcutter, gatherer, and Laborer as the situation of the People changes. Whatever it takes up, it stays with it for at least one Day; being a Laborer counts as work under this rule.
2. **The first gatherer's hut is free too when Wood is lacking**, under the same conditions as the first woodcutter's hut (ticket 10).

Rule 1 replaces the fixed share of Villagers per hut type (`workerShare`), which was never in the spec: how many work in the huts and how many haul and build now follows from need. It changes user story 41 and the "keeps it" in the spec and in `docs/game-design.md`. Rule 2 is the option chosen for ticket 11.

Read first: `../spec.md` (sections "Jobs and logistics", "Construction", user stories 24, 25, 29, 37 to 43, 47), `GLOSSARY.md`, ADR 0003, the comments of tickets 07, 08, 10 and 11.

**Blocked by:** 10

**Status:** ready-for-agent

- [ ] When one shortage eases and another grows, Villagers move to the work that answers it, both between huts and between a hut and Laborer (tested).
- [ ] Nobody changes work before one Day in the same work, Laborers included; the length comes from the settings (tested).
- [ ] Goods piling up in the huts, or Building Sites waiting for hauling and building, count as a need for Laborers: hauling and building never stop for lack of hands while others gather (tested).
- [ ] A change never loses a Resource: a Villager finishes or puts down what it carries (tested).
- [ ] The village does not swing: in a steady village, most Villagers do not change work every Day (tested).
- [ ] `workerShare` is gone, and a People of fewer than 5 Villagers can have a woodcutter's hut (tested).
- [ ] No new hut of a type starts while one is under construction or has free Job places, as before.
- [ ] The first gatherer's hut is free when Wood is lacking; only the first (tested). With no Wood and a Foraging Zone that has bushes but no trees, the village stops starving (tested).
- [ ] The whole-village and determinism tests of ticket 10 still pass on their seeds, and nobody starves in 30 Days on seeds 1 to 24.
- [ ] The recovery table of ticket 11 is measured again and written there.
- [ ] The spec, `docs/game-design.md` and, if a definition changes, `GLOSSARY.md` say the new rules.
