# 06: Homes built by those who have none

**What to build:** When the Player paints a Housing Zone, Villagers without a Home start one there on their own. They pick the spot themselves, a Building Site appears, Laborers carry Wood from the Camp to it by hand, then build it over time. The finished Home takes in Villagers up to its room; they rest there and go there at night. Without a Housing Zone, no Home is ever started. This is the first full run of the game's core loop: Zone, then Villagers decide.

This ticket builds the general construction flow (site choice, Building Site, delivery, building) that tickets 07 and 08 reuse.

Read first: `../spec.md` (sections "Construction", "Jobs and logistics", "Villager decisions", "Starting values", user stories 23, 26 to 28, 30 to 34, 38, 49, 50, 52), `GLOSSARY.md`, ADRs 0001 and 0003.

**Blocked by:** 04, 05

**Status:** ready-for-agent

- [ ] With a Housing Zone painted and Wood at the Camp, at least one Home stands after two Days (tested).
- [ ] With no Housing Zone, no Home and no Building Site ever appear (tested).
- [ ] A new Home is started only when no Home under construction already has room for the Villagers still without one (tested).
- [ ] The spot is chosen by score: flatter is better, closer to the Camp and to Trails is better, too close to other Buildings is worse. The scoring takes the Building type, so later types can add their own preferences.
- [ ] Homes stand at free positions and rotations; no Building overlaps another, stands on water, or stands outside a matching Zone (tested).
- [ ] A Building Site waits for the Wood it costs. Villagers carry it from the Camp one unit at a time, visibly in hand; the Camp's stock falls by the same amount (tested).
- [ ] Once the Wood is delivered, Villagers build the Home over time; the state exposes progress.
- [ ] If the Camp runs out of Wood, the Building Site waits and resumes when Wood is available (tested).
- [ ] A finished Home takes in Villagers up to its room; each Villager has at most one Home (tested).
- [ ] Villagers with a Home rest there and go there at night; Villagers without one keep using the Camp, where rest is slower (tested).
- [ ] Erasing the Zone under a finished Home leaves the Home standing; erasing under an empty spot stops new construction there (tested).
- [ ] Hauling and building are activities in the urgency scoring; a hungry or tired Villager still eats or rests first.
- [ ] Building Sites and Homes are drawn as distinct placeholder shapes, and a Building Site visibly rises as work goes on.
- [ ] The status display shows the Wood at the Camp and the number of Villagers without a Home.
