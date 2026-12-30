# 08: Gatherer's hut

**What to build:** When the People is short of food and the Player has painted a Foraging Zone, Villagers start a gatherer's hut there, near berry bushes. Gatherers pick Berries from bushes near the hut and bring them to it; Laborers carry them to the Camp, where hungry Villagers eat them. Picked bushes empty and refill over time. With this ticket the village can feed itself for good: the starting Berries are no longer the only food.

Read first: `../spec.md` (sections "Construction", "Jobs and logistics", "Starting values", user stories 25, 29, 35 to 37, 43, 46, 47), `GLOSSARY.md`, ADR 0003.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] With a Foraging Zone painted and a food shortage, a gatherer's hut is built, gets workers, and the Camp's Berries rise over the following Days (tested).
- [ ] No new gatherer's hut starts while one is under construction or has free Job places (tested).
- [ ] The food shortage is measured from the Camp's Berries per Villager; the threshold comes from the settings.
- [ ] When Wood and food are both short, the more urgent shortage is answered first, and both huts are eventually built in the same Foraging Zone (tested).
- [ ] The hut's spot is scored with closeness to berry bushes counting in its favour.
- [ ] A gatherer picks from the nearest bush with Berries within the hut's work radius and carries one unit to the hut; the bush holds less (tested).
- [ ] An empty bush refills after the time in the settings; an empty bush looks different from a full one (tested for the state).
- [ ] Laborers carry Berries from the hut to the Camp (tested).
- [ ] Starting from a Camp with no Berries and a Foraging Zone painted, starving Villagers still build the hut, food arrives, and they stop starving (tested).
- [ ] The hut is drawn as its own placeholder shape.
