# 09: Trails

**What to build:** Where Villagers walk often, a Trail appears on the ground. Villagers walk faster on Trails and prefer them when choosing a route, so busy routes reinforce themselves. A Trail that nobody uses fades away. The Player sees the village draw its own road network.

Read first: `../spec.md` (section "Movement and Trails", user stories 58 to 60), `GLOSSARY.md`, ADR 0001.

**Blocked by:** 03

**Status:** ready-for-agent

- [x] Each Villager adds wear to the cells it walks on; the state exposes the Trail wear field.
- [x] Wear decays over time; a cell above the threshold counts as a Trail (tested).
- [x] Cells on a route walked repeatedly become a Trail; when the walking stops, the Trail fades back to nothing (tested).
- [x] Walking on a Trail is faster, by the factor in the settings (tested).
- [x] Pathfinding prefers Trails: given a Trail that is a little longer than the straight route, a Villager takes the Trail (tested).
- [x] Wear rates, decay, threshold, and speed factor come from the settings.
- [x] Trails are drawn as a soft-edged tint on the ground that strengthens with wear; the cells do not show.
- [x] Trails never form on water or inside Building footprints.

## Comments

Implementation notes (ticket 09):

- **How the untested modules were checked.** The Trail tint was driven in headless Chrome. The production build, after merging tickets 04 and 05, ran at 4x with the default settings into the second Day: Trails around the Camp by day and by night, no console errors, 60 frames per second, slowest frame 18 ms. A throwaway page with other settings showed, before ticket 05 was merged, Trails from very close, from the usual height and from afar, Trails under both Zone tints, and a Trail getting fainter and then gone after the walking stopped. Not looked at: the frame rate with 300 Villagers. No human has played it by hand yet, so the wear numbers and the strength of the tint are a first guess.
- **State.** `state.trails` holds `wear` (one number per cell, row by row), `threshold` (a cell with at least this much wear is a Trail) and `maxWear`. The last two are beyond the spec's list: the Renderer needs `maxWear` for the strength of the tint, and the choice of a building spot will need `threshold`.
- **Settings.** A new `trails` group: `wearPerMetre`, `wearLostPerSecond`, `threshold`, `maxWear`, `speedFactor`. Wear goes down by a fixed amount per second, not by a share of what is left, so a rarely used track never adds up to a Trail and a Trail is gone in a known time. With the defaults, a cell crossed more than 3 times a Day ends up a Trail, and a fully worn Trail nobody uses stops being one after 2 Days and is gone after 4.
- **Choosing a route.** On a Trail a metre costs 1 / `speedFactor`, so a Trail is taken when it is the quicker way. Below the threshold the cost already goes down with the wear, although walking there is not faster yet: this draws walkers to the same faint track. `TrailField.cheapestMetre` keeps the search exact; if other ground ever becomes cheaper than a Trail, lower it.
- **Speed of a Villager.** `walkSpeed()` in `villagers.ts` multiplies the starving factor and the Trail factor. Tests that check a walking speed or a straight route should pass `trails: { speedFactor: 1 }`; two older tests now do.
- **Buildings.** `stampFootprint` wipes the wear under a new Building, and cells blocked for walking never wear. Only the second part is tested, on the Camp: no Building can rise on a Trail before ticket 06, which should test the first.
- **Cost.** Only worn cells recover, a twentieth of them at each step, so each one recovers every 2 seconds of game time. The Renderer reads the wear field a sixtieth per frame and sends the 1 MB picture to the graphics card at most once every 60 frames, only if it changed; the tint is therefore up to about a second behind.
- **Ground tint.** Trails use `createGroundTint` of ticket 04, which gained three optional numbers (`blurSpacing`, `showFrom`, `fullFrom`) for thin lines whose strength follows the field. The Zones look as before.
- **Step time.** Measured with 300 Villagers on the 1024 x 1024 map, over 4000 steps after 10 minutes of game time, tickets 04 and 05 merged. Default settings: 0.03 ms on average, worst step 3.4 ms.
- **Slow steps at nightfall.** When the night begins, every Villager looks for its way to the Camp in the same step. That is harmless with the default stroll of 20 m, but with 300 Villagers spread up to 150 m away that one step took 260 ms (235 ms with Trails that give no advantage), and up to 400 m away 2.2 s (1.5 s). It comes mostly from the activities of ticket 05, and Trails add to it because cheaper ground makes the search look further. Once Jobs send Villagers far from the Camp, the searches should be spread over several steps.
