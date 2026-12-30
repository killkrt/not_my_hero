# 06: Homes built by those who have none

**What to build:** When the Player paints a Housing Zone, Villagers without a Home start one there on their own. They pick the spot themselves, a Building Site appears, Laborers carry Wood from the Camp to it by hand, then build it over time. The finished Home takes in Villagers up to its room; they rest there and go there at night. Without a Housing Zone, no Home is ever started. This is the first full run of the game's core loop: Zone, then Villagers decide.

This ticket builds the general construction flow (site choice, Building Site, delivery, building) that tickets 07 and 08 reuse.

Read first: `../spec.md` (sections "Construction", "Jobs and logistics", "Villager decisions", "Starting values", user stories 23, 26 to 28, 30 to 34, 38, 49, 50, 52), `GLOSSARY.md`, ADRs 0001 and 0003.

**Blocked by:** 04, 05

**Status:** ready-for-agent

- [x] With a Housing Zone painted and Wood at the Camp, at least one Home stands after two Days (tested).
- [x] With no Housing Zone, no Home and no Building Site ever appear (tested).
- [x] A new Home is started only when no Home under construction already has room for the Villagers still without one (tested).
- [x] The spot is chosen by score: flatter is better, closer to the Camp and to Trails is better, too close to other Buildings is worse. The scoring takes the Building type, so later types can add their own preferences.
- [x] Homes stand at free positions and rotations; no Building overlaps another, stands on water, or stands outside a matching Zone (tested).
- [x] A Building Site waits for the Wood it costs. Villagers carry it from the Camp one unit at a time, visibly in hand; the Camp's stock falls by the same amount (tested).
- [x] Once the Wood is delivered, Villagers build the Home over time; the state exposes progress.
- [x] If the Camp runs out of Wood, the Building Site waits and resumes when Wood is available (tested).
- [x] A finished Home takes in Villagers up to its room; each Villager has at most one Home (tested).
- [x] Villagers with a Home rest there and go there at night; Villagers without one keep using the Camp, where rest is slower (tested).
- [x] Erasing the Zone under a finished Home leaves the Home standing; erasing under an empty spot stops new construction there (tested).
- [x] Hauling and building are activities in the urgency scoring; a hungry or tired Villager still eats or rests first.
- [x] Building Sites and Homes are drawn as distinct placeholder shapes, and a Building Site visibly rises as work goes on.
- [x] The status display shows the Wood at the Camp and the number of Villagers without a Home.

## Comments

Implementation notes (ticket 06):

- **How the untested modules were checked.** The production build was driven in headless Chromium (seeds 1 and 3, default settings, 2x and 4x), with no console errors and 60 frames per second (slowest frame 17 ms). Screenshots show Building Sites, logs in the hands of the carriers, the log pile, the walls rising and the finished Homes; all 10 Villagers had a Home on Day 2. The status display was read in both languages. No human has played it by hand yet. The frame rate with 300 Villagers was not measured.
- **Adding a Building type.** (1) Name it in `BuildingType` (`state.ts`). (2) Add its size, cost, work, room and site preferences to `BuildingsSettings` and the defaults (`settings.ts`). (3) Give it a Zone Type in `zoneTypeFor` (`construction.ts`). (4) Decide when to call `construction.start(type)`: `Homes.advance` is the example, called from `decideWhatToBuild` in `world.ts`. (5) React to it being finished in the `onFinished` callback in `world.ts`. (6) Draw it in `shapes` (`renderer/buildings.ts`); the Building Site shape is shared. Delivery and building then work as they are.
- **Adding a site preference** (trees, bushes). Add a weight to `SitePreferences`, give every Building type a value (0 for a Home), and add a term from 0 to 1 with the same name to `terms` in `siteChoice.ts`. The compiler points out what is missing.
- **When a Home is started.** When the room of all the Building Sites together is less than the number of Villagers without a Home, and it is day. So 10 Villagers start three Homes one after the other, not one at a time. At most one start every `secondsBetweenStarts`.
- **Building Sites compete for Wood, the oldest first** (`Haul.findTrip`, `Build.findWorkplace`). With many Villagers without a Home, the sites can claim all the Camp's Wood and a hut started later has to wait: ticket 07 needs to decide whether huts go first, or the village can get stuck without Wood.
- **More hauling.** A trip is `{ resource, from, to }`, claimed before setting off. Hauling from a hut to the Camp is one more case in `Haul.findTrip`. `Haul` treats everything in a Villager's hands as its own: a worker who carries Wood to its hut needs its Job to score above `deliverUrge` (0.4), or its own way to tell the two apart.
- **Activities.** They are now listed in `world.ts`, not in `Villagers.settle`. An activity can have `interrupted(villager)`, called when the Villager turns to something else. `goBeside` can be asked for another Building at any time. `paceOf(villager, needs)` is the pace of a starving Villager, for any work.
- **Tiredness.** Building counts as `awake`: "working makes a Villager tired faster" is a checkbox of ticket 07, which should make `Build.act` return the new exertion too.
- **State.** A Building has `woodCost`, `progress` (below 1 it is a Building Site) and `room`; a Villager has `home` (a Building id or null) and `carrying`. The Wood stays in the site's `resources` until it is finished, then it is used up.
- **Footprints.** `clearance` keeps 2 m free of water and of other Buildings around each Building, so no Building ever cuts a place off. Villagers caught under a new Building Site walk straight out first (`walkOut`), and routes that cross it are dropped (`makeWay`). Nothing is built on top of a tree or a berry bush; trees that grow back should in turn avoid `buildBlocked` cells.
- **Erasing under a Building Site.** A site already started is still finished: the spec only stops new construction.
- **Resting at Home** means standing beside it, as at the Camp: nobody can enter a footprint.
- **Routes.** `grid.landmass` numbers the pieces of land that water separates, so routes, spots and building sites across the water are ruled out without a search. `movement.searchedCellsPerStep` spreads the searches over several steps, and `movement.maxSearchedCells` now covers the whole map by default.
- **Step time.** Measured with 300 Villagers on the 1024 x 1024 map over 4 Days, with a painted Housing Zone of 60 m radius. Beside the Camp with the default 40 Wood: 0.1 ms on average, worst step 12 ms. With 1000 Wood: 0.2 ms, worst 8 ms. With 1000 Wood and the Zone 150 m away: 0.8 ms, worst 11 ms (167 ms before the searches were spread out).
- **A test that puts Wood in the Camp by hand.** Nothing brings Wood to the Camp yet, so the test where a Building Site resumes writes to the state. Ticket 07 can replace that with real woodcutters.
