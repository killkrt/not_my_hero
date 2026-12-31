# 12: Long route searches make some steps slow with 300 Villagers

**What to build:** Keep every step short when hundreds of Villagers walk 150 m or more, by bounding the longest single search for a route.

Read first: `../spec.md` (section "Movement and Trails", "Further Notes" on scale), ADR 0001, the comments of tickets 06, 09 and 10.

**Blocked by:** none

**Status:** needs-triage

`movement.searchedCellsPerStep` (40 000) spreads the searches of a step over several steps, but a search that has begun is always finished. One long search can explore well over 100 000 cells by itself. Trails make it worse: because a metre on a Trail costs less, the search cannot rule out detours and looks further around.

It cannot be noticed in milestone 1: with 10 Villagers, and with 300 near the Camp, no step takes more than 11 ms. The measurements are in the comments of ticket 10. It matters once several Peoples or far-off Buildings exist (milestone 2 and later).

Options to weigh:

- Stop a search when the step's budget runs out and go on with it at the next step.
- Search on a coarser grid first, then refine the route along it.
- Share one search among all those who go to the same Building (a flow field from the Camp).

- [ ] With 300 Villagers and Zones 300 m from the Camp, no step takes more than 16 ms.
- [ ] Routes stay the cheapest ones, Trails included, and the same seed still gives the same world.
