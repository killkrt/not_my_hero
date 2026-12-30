# 03: Camp and Villagers who walk

**What to build:** The map starts with one People: a Camp on suitable land, holding the starting Wood and Berries, and 10 adult Villagers beside it. With nothing else to do yet, the Villagers stroll around the Camp, walking around water, the Camp itself, and steep slopes. The Player sees each Villager as a separate moving figure.

Read first: `../spec.md` (sections "Map generation", "Hidden grid", "Movement and Trails", "Starting values", user stories 10 to 12, 61), `GLOSSARY.md`, ADRs 0001 and 0003.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Every generated map has a Camp on flat, dry land with woods and berry bushes within reach (tested over several seeds).
- [ ] The Camp holds the starting Wood and Berries from the settings.
- [ ] The Camp's footprint is stamped on the hidden grid and blocks walking and building.
- [ ] 10 adult Villagers start beside the Camp; the number comes from the settings.
- [ ] Pathfinding runs on the hidden grid: water and Building footprints are impassable, slope raises the cost.
- [ ] Over a long run, no Villager is ever on water, inside a footprint, or outside the map (tested).
- [ ] Idle Villagers stroll near the Camp rather than standing still.
- [ ] The state exposes each Villager's position and current activity.
- [ ] The Camp and the Villagers are drawn as placeholder shapes, Villagers with instancing; movement looks smooth between steps.
- [ ] The status display shows the number of Villagers (if ticket 02 is done; otherwise leave it to whichever lands second).
