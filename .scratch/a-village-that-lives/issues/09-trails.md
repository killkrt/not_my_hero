# 09: Trails

**What to build:** Where Villagers walk often, a Trail appears on the ground. Villagers walk faster on Trails and prefer them when choosing a route, so busy routes reinforce themselves. A Trail that nobody uses fades away. The Player sees the village draw its own road network.

Read first: `../spec.md` (section "Movement and Trails", user stories 58 to 60), `GLOSSARY.md`, ADR 0001.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Each Villager adds wear to the cells it walks on; the state exposes the Trail wear field.
- [ ] Wear decays over time; a cell above the threshold counts as a Trail (tested).
- [ ] Cells on a route walked repeatedly become a Trail; when the walking stops, the Trail fades back to nothing (tested).
- [ ] Walking on a Trail is faster, by the factor in the settings (tested).
- [ ] Pathfinding prefers Trails: given a Trail that is a little longer than the straight route, a Villager takes the Trail (tested).
- [ ] Wear rates, decay, threshold, and speed factor come from the settings.
- [ ] Trails are drawn as a soft-edged tint on the ground that strengthens with wear; the cells do not show.
- [ ] Trails never form on water or inside Building footprints.
