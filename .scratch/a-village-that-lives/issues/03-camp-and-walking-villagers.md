# 03: Camp and Villagers who walk

**What to build:** The map starts with one People: a Camp on suitable land, holding the starting Wood and Berries, and 10 adult Villagers beside it. With nothing else to do yet, the Villagers stroll around the Camp, walking around water, the Camp itself, and steep slopes. The Player sees each Villager as a separate moving figure.

Read first: `../spec.md` (sections "Map generation", "Hidden grid", "Movement and Trails", "Starting values", user stories 10 to 12, 61), `GLOSSARY.md`, ADRs 0001 and 0003.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] Every generated map has a Camp on flat, dry land with woods and berry bushes within reach (tested over several seeds).
- [x] The Camp holds the starting Wood and Berries from the settings.
- [x] The Camp's footprint is stamped on the hidden grid and blocks walking and building.
- [x] 10 adult Villagers start beside the Camp; the number comes from the settings.
- [x] Pathfinding runs on the hidden grid: water and Building footprints are impassable, slope raises the cost.
- [x] Over a long run, no Villager is ever on water, inside a footprint, or outside the map (tested).
- [x] Idle Villagers stroll near the Camp rather than standing still.
- [x] The state exposes each Villager's position and current activity.
- [x] The Camp and the Villagers are drawn as placeholder shapes, Villagers with instancing; movement looks smooth between steps.
- [x] The status display shows the number of Villagers (if ticket 02 is done; otherwise leave it to whichever lands second).

## Comments

Implementation notes (ticket 03):

- **How the untested modules were checked.** The Camp, the Villagers and the status display were driven in headless Chrome (dev server and production build, seeds 1 and 18), with no console errors. Screenshots show the Camp as a tent, 10 separate figures around it that are elsewhere 5 and 10 seconds later, and "Villagers: 10" in the status display, which turns to "Abitanti: 10" with the language switch. Smooth movement was checked two ways: 40 frames captured about 70 ms apart (less than the 100 ms of a step) were all different while the game ran and all identical while paused; and the figures' positions were read back from a throwaway script at several points between two steps. No human has played it by hand yet.
- **"Inside a footprint".** A footprint blocks every cell it touches, not only the cells with their centre inside. This way no free position on a walkable cell is ever under the Building, so figures do not clip into it.
- **"Adult".** There is no age in the state: children do not exist before milestone 3, so every Villager is an adult.
- **No Camp, no People.** A map with no dry, level clearing (for example one that is all water) starts with no Camp and no Villagers instead of failing.
- **Within reach.** The Camp counts only the trees and berry bushes that can be walked to without crossing water, at most `camp.reach` metres away. They are preferred, not required: a map with no berry bushes still gets a Camp.
- **Routes.** A* on the hidden grid, 8 directions, no cutting the corner of a blocked cell. A step costs its length times (1 + `movement.slopeCost` x slope squared). Villagers walk from cell centre to cell centre, so up close a route shows the 8 directions; smoothing routes is left for later.
- **Extra state and settings beyond the spec's list.** `state.walkBlocked` and `state.buildBlocked` (the two blocked fields of the hidden grid) and a Building's `width` and `depth` are exposed so that tests and the Renderer can see footprints. New settings groups: `camp`, `villagers`, `movement`.
- **Camera.** It now starts on the Camp, at 90 m, so the Villagers can be told apart at once.
- **Step time.** Measured once with 300 Villagers on the 1024 x 1024 map. Strolling with the default settings: about 0.03 ms per step, worst step 0.3 ms. All 300 walking without pause to spots up to 150 m away: 0.5 ms on average, worst step 41 ms. Up to 400 m away: 1.3 ms on average, worst step 84 ms. The worst steps are searches for a spot that cannot be reached, which explore every cell they are allowed to (`movement.maxSearchedCells`, 200 000 by default) before giving up. Later work should avoid asking for routes to places that cannot be reached, or mark which parts of the land are connected.
