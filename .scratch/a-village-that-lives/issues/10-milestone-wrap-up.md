# 10: Milestone wrap-up

**What to build:** Proof that the milestone's promise holds end to end: starting from a fresh map, the Player only paints one Housing Zone and one Foraging Zone, and the village lives on its own for many Days. This ticket adds the whole-village test, measures the simulation at the target scale, tunes the starting values by playing, and closes the milestone in git.

Read first: `../spec.md` (sections "Solution", "Testing Decisions", "Further Notes"), `docs/game-design.md` (milestone list), `CLAUDE.md` (git rules).

**Blocked by:** 08, 09

**Status:** ready-for-agent

- [ ] A whole-village test, through the Simulation interface only: from a fresh world with one Housing Zone and one Foraging Zone painted, after ten Days there are Homes for every Villager, both huts are staffed, the Camp holds Wood and Berries, no Villager is starving, and Trails link the Camp to the huts.
- [ ] The same test passes on several seeds.
- [ ] A determinism test: the same seed and the same Interventions at the same steps give an identical state after ten Days.
- [ ] A scale measurement: a world created with 300 Villagers through the settings is stepped for a Day at 4x, and the time per step is written down in the ticket's comments, with a note on whether it fits a smooth frame.
- [ ] Any performance problem found is either fixed or recorded as a new ticket; it is not left silent.
- [ ] A manual playthrough in the browser of at least five Days at mixed speeds, checking every user story in the spec; anything that fails is fixed or recorded.
- [ ] Starting values are adjusted so that an untouched village with sensible Zones neither starves nor stalls; the final values are updated in the spec's table.
- [ ] `docs/game-design.md` is updated where this milestone changed a decision.
- [ ] All tests pass and the game builds.
- [ ] The milestone branch ends with a commit, as the project rules require.
