# Milestone 1: A village that lives

Status: ready-for-agent

Terms in capitals are defined in `GLOSSARY.md`. The whole-game design is in `docs/game-design.md`; ADRs 0001 to 0004 in `docs/adr/` bind this work.

## Problem Statement

The Player has a design for a city builder with indirect control, but nothing to play. Nobody knows yet whether the core idea holds: paint Zones, then watch Villagers decide for themselves what to build, where, and when. Until that loop runs on screen, every other part of the design (Faith, threats, Seasons, other Peoples) rests on an untested base, and there is no code foundation to build them on.

## Solution

A first playable version in the browser. The Player opens the game and sees a generated map with one People: a Camp and 10 Villagers. The Player paints Housing and Foraging Zones with a brush. The Villagers, on their own, put up a woodcutter's hut and a gatherer's hut in the Foraging Zone, take up Jobs there and change them as the village needs, fell trees and pick Berries, carry Wood and Berries by hand to the Camp, and build Homes in the Housing Zone for those who have none. They get hungry and eat, get tired and rest, and go Home at night. Trails appear where they walk most. The Player can pause, speed up time, and move the camera to watch.

There is no way to lose and no goal yet. The milestone is done when the village visibly lives without the Player doing anything but painting Zones.

## User Stories

### Starting and looking around

1. As a Player, I want the game to open in my desktop browser with no install, so that I can start playing at once.
2. As a Player, I want a new map generated from a seed, so that every game is different.
3. As a Player, I want to enter a seed and get the same map again, so that I can replay or share a map.
4. As a Player, I want the map to have hills, woods, berry bushes, and water, so that the land offers choices about where to zone.
5. As a Player, I want water to appear wherever the land is below a fixed level, so that lakes and shores read clearly.
6. As a Player, I want the map edges to be impassable, so that Villagers never walk off the world.
7. As a Player, I want to pan, rotate, and zoom the camera with mouse and keyboard, so that I can watch any part of the map from any angle.
8. As a Player, I want the terrain to look free-form with no visible grid, so that the village feels organic.
9. As a Player, I want the game text in Italian or English, chosen from my browser language and switchable, so that I can play in my language.

### The starting People

10. As a Player, I want my People to start with a Camp and 10 adult Villagers on suitable land, so that there is something to guide from the first second.
11. As a Player, I want the Camp to hold some starting Wood and Berries, so that the Villagers can build and eat before production starts.
12. As a Player, I want to see each Villager as a separate figure that walks around, so that I can follow individuals.

### Painting Zones

13. As a Player, I want to pick a Zone Type (Housing or Foraging) and paint it on the land with a brush, so that I tell the Villagers where they may build and for what.
14. As a Player, I want to change the brush size, so that I can paint both large areas and fine edges.
15. As a Player, I want a free-form painted shape, not squares, so that Zones follow valleys and shores.
16. As a Player, I want painting over an existing Zone to replace its Zone Type, so that I can change my mind.
17. As a Player, I want an eraser, so that I can remove a Zone.
18. As a Player, I want each Zone Type shown in its own colour on the ground, so that I can see what is zoned and for what.
19. As a Player, I want painting to be impossible on water, so that Zones only cover land Villagers can use.
20. As a Player, I want painting Zones to cost nothing, so that I can zone freely.
21. As a Player, I want to paint while the game is paused, so that I can plan calmly.
22. As a Player, I want no way to place a Building myself, so that the game stays one of indirect control.

### Villagers decide what to build

23. As a Player, I want Villagers with no Home to start a Home in a Housing Zone on their own, so that housing follows the Villagers' own lives.
24. As a Player, I want Villagers to start a woodcutter's hut in a Foraging Zone when the People is short of Wood, so that production follows real shortages.
25. As a Player, I want Villagers to start a gatherer's hut in a Foraging Zone when the People is short of food, so that they feed themselves without my orders.
26. As a Player, I want Villagers to build nothing where no matching Zone exists, so that my Zones really are the only permission to build.
27. As a Player, I want Villagers to pick the exact spot themselves, preferring flat ground, closeness to what the Building needs (trees for the woodcutter, bushes for the gatherer, the Camp, Trails), and some distance from other Buildings, so that the village layout makes sense without my placing anything.
28. As a Player, I want Buildings placed at free positions and rotations, so that the village does not look gridded.
29. As a Player, I want Villagers not to start a new hut of a type while one is still under construction or still has free Job places, so that they do not build ten huts at once.
30. As a Player, I want each Building to cost Resources, so that building depends on the economy.
31. As a Player, I want to see a Building Site appear, receive Wood, and rise over time, so that I can follow construction.
32. As a Player, I want a Building Site to wait when Wood runs out and resume when it arrives, so that shortages slow building without breaking it.

### Resources carried by hand

33. As a Player, I want Wood and Berries to exist as physical things at a precise place, so that distance matters.
34. As a Player, I want to see Villagers carry Resources in their hands, so that logistics is visible.
35. As a Player, I want trees to disappear when felled and berry bushes to empty when picked, so that gathering changes the land.
36. As a Player, I want berry bushes to refill and trees to grow back slowly, so that the village can last.
37. As a Player, I want woodcutters and gatherers to bring what they collect to their hut, and Laborers to carry it from the hut to the Camp, so that I see a chain of work.
38. As a Player, I want Laborers to carry Wood from the Camp to Building Sites, so that construction is fed by the stores.
39. As a Player, I want to see how much Wood and how many Berries the Camp holds, so that I can judge how the village is doing.

### Jobs

40. As a Player, I want each hut to offer a few Job places, so that Buildings need workers.
41. As a Player, I want Villagers to change work on their own as the village needs, between the huts and the work of a Laborer, each staying with the same work for at least one Day, so that the village answers what is short and I can still follow who does what.
42. As a Player, I want Villagers without a Job to be Laborers who carry and build, so that someone always does the hauling.
43. As a Player, I want a woodcutter to fell trees near its hut and a gatherer to pick Berries near its hut, so that where a hut stands decides what gets harvested.

### Needs

44. As a Player, I want each Villager to get hungry over time, so that food matters.
45. As a Player, I want a hungry Villager to walk to the Camp and eat Berries, so that it looks after itself.
46. As a Player, I want a Villager with no food available to become starving, moving and working slowly, so that a food shortage is visible and has a cost.
47. As a Player, I want a starving Villager to keep working and never die in this milestone, so that the village can always recover once I zone for food.
48. As a Player, I want each Villager to get tired, faster when working, so that rest matters.
49. As a Player, I want a tired Villager to rest at its Home, so that Homes have a purpose.
50. As a Player, I want a Villager without a Home to rest at the Camp, more slowly, so that being homeless is worse but not fatal.
51. As a Player, I want each Villager to act on whichever Need is most urgent, so that behaviour looks individual and sensible.
52. As a Player, I want a Home to have limited room, so that a growing village needs more Homes.

### Day and night

53. As a Player, I want a day and night cycle of 4 real minutes at normal speed, so that the world has a rhythm.
54. As a Player, I want the light to change through dawn, day, dusk, and night, so that I can read the time at a glance.
55. As a Player, I want Villagers to stop work and go Home (or to the Camp) to rest at night, so that the village sleeps.
56. As a Player, I want Villagers to go back to work in the morning, so that the daily rhythm repeats by itself.
57. As a Player, I want to see the current day number and time of day, so that I know how long the village has lived.

### Trails

58. As a Player, I want a Trail to appear where Villagers walk often, so that the village draws its own roads.
59. As a Player, I want Villagers to walk faster on Trails and to prefer them, so that Trails reinforce themselves.
60. As a Player, I want an unused Trail to fade, so that the network follows how the village lives now.
61. As a Player, I want Villagers to walk around water, Buildings, and steep slopes, so that movement looks believable.

### Time controls and status

62. As a Player, I want to pause the game, so that I can look around.
63. As a Player, I want to run the game at 1x, 2x, and 4x, so that I can skip quiet stretches.
64. As a Player, I want the game to stay smooth at 4x, so that speeding up is usable.
65. As a Player, I want a small status display with day, time, number of Villagers, number without a Home, and Wood and Berries at the Camp, so that I can read the village without clicking around.

### For those who build the game

66. As a developer, I want the simulation to run without a browser or any graphics, so that rules are checked by automated tests.
67. As a developer, I want the same seed and the same Interventions at the same steps to always give the same world, so that tests are repeatable and bugs can be replayed.
68. As a developer, I want game speed to mean more simulation steps per frame, so that 2x and 4x never change the outcome.
69. As a developer, I want rendering to hold no game facts of its own, so that what the Player sees is always the simulation state.
70. As a developer, I want every tuning number in one settings object passed when the world is created, so that tests can shorten days or change costs without touching the rules.

## Implementation Decisions

### Shape

- **Tooling.** TypeScript in strict mode, Three.js for 3D, Vite to run and bundle, Vitest for tests, npm as package manager. No game engine.
- **Four modules.**
  - **Simulation.** Owns every game fact and rule. Knows nothing about Three.js, the DOM, or wall-clock time. This is the one tested module, and it is deliberately deep: a small interface over map generation, the hidden grid, pathfinding, Villager decisions, construction, and logistics.
  - **Renderer.** Draws the simulation state with Three.js. Holds no game facts.
  - **Controls and HUD.** Camera, brush, Zone Type picker, time controls, status display, language switch. Turns Player input into Interventions.
  - **Game loop.** Converts real time and the chosen speed into a number of fixed simulation steps per frame, with a cap per frame so a slow frame cannot snowball.

### Simulation interface

The interface has four parts and nothing else:

- **Create** a world from a seed and a settings object. Every tuning number lives in the settings, with defaults.
- **Submit an Intervention.** In this milestone: paint a brush stroke (centre, radius, Zone Type) or erase one (centre, radius).
- **Advance** by exactly one fixed step.
- **Read the state**, read-only: the clock (day number, time of day, night or day); terrain heights and water level; the Zone field; the Trail wear field; Villagers (position, Need levels, current activity, whether it is gathering or building at this moment, carried Resource, Home, Job); Buildings and Building Sites (type, position, rotation, progress, Resources held, Job places); trees and berry bushes.

All randomness comes from a generator seeded at creation. Nothing in the simulation reads the system clock or any global random source.

### Hidden grid (ADR 0001)

- The map is a square of 1024 × 1024 cells of 1 m.
- Per-cell fields: terrain height, Zone Type, Trail wear, and whether the cell is blocked for walking and for building.
- Villagers, Buildings, trees, and bushes have free positions; Buildings also a free rotation. A Building stamps its footprint onto the cells.
- A brush stroke sets the Zone Type of every land cell within its radius. Water cells are never zoned.

### Map generation

- From the seed: a height field with hills, a fixed water level, woods as clusters of trees, and scattered berry bushes.
- The Camp is placed on flat, dry land with woods and bushes within reach, and the 10 Villagers start beside it.
- Deposits and Dens are not generated yet.

### Clock

- Fixed step; a Day lasts 4 real minutes at 1x, with the last third as night.
- Seasons and Years are not modelled yet; Berries are always in season.

### Villager decisions (ADR 0003)

- Each Villager scores its candidate activities by urgency and takes the highest: eat, rest, do its Job, haul, build, idle.
- Two Needs: hunger and tiredness. Night adds a strong urge to go Home and rest.
- Hunger rises steadily; eating a unit of Berries at the Camp lowers it. At maximum hunger the Villager is starving: it moves and works at reduced speed, keeps working, and does not die.
- Tiredness rises while awake, faster while working; resting at Home lowers it, resting at the Camp lowers it more slowly.
- In this milestone every Villager knows the whole map. The Known World and Traces come later.

### Jobs and logistics

- Each hut offers a fixed number of Job places. Villagers without a Job are Laborers.
- **Villagers change work as the People needs.** What is gathered already comes first: when there are fewer than half the Laborers it takes for the goods waiting in the huts and for the Building Sites, workers leave their huts to carry and build, those of the farthest hut first, and no Laborer takes a Job. Otherwise Laborers take free places where Wood or food is short, and workers move from a hut whose good is plentiful to one whose good is clearly shorter. Goods waiting in the huts do not count as short.
- **One Day at least.** Whoever takes up a work, that of a Laborer included, stays with it for one Day. At the start of the game everybody is free to take a Job at once. When nobody may change yet, a new hut waits for its workers.
- **Somebody always stays.** The last Laborer never takes a Job, and the last woodcutter and the last gatherer stay too. With fewer than 4 Villagers only the first of these holds; one all alone does each work in its turn.
- A Villager that changes work first delivers what it has in its hands.
- A woodcutter fells the nearest tree within the work radius of its hut and brings the Wood to the hut. A gatherer does the same with berry bushes.
- Laborers carry Resources from huts to the Camp and from the Camp to Building Sites.
- A Villager carries one unit at a time.
- The Camp is the only store. Storehouses come in milestone 2.

### Construction

- **Homes** are started by Villagers who have none, when a Housing Zone has a suitable free spot and no Home under construction already has room for them.
- **Huts** are started by the People's most urgent shortage that a Foraging Zone can answer: Wood shortage starts a woodcutter's hut, food shortage a gatherer's hut. No new hut of a type starts while one is under construction or has free Job places, for a Day after the last one was finished, or when everybody is needed more elsewhere. A shortage of Wood never counts as more than "all of it is missing", however much the Building Sites want, while hungry Villagers add to the shortage of food: food comes first when both are missing.
- **The first hut of each type is free when Wood is lacking.** While the People has no woodcutter's hut and the Camp's Wood is not enough for one, Villagers build it without Wood, or with what its Building Site has already got if the Wood runs out halfway. The same holds for the first gatherer's hut. It still takes the building time and a Foraging Zone with trees or bushes. Every later hut costs its Wood. This way the People can always get Wood and food again.
- **Site choice.** Every candidate spot in the Zone gets a score: flatter is better, closer to what the Building needs is better (trees, bushes, the Camp, Trails), too close to other Buildings is worse. The best spot wins, at a rotation that fits the ground.
- **Flow.** A Building Site is created, Laborers deliver the Wood it costs, then Laborers build it over time. If Wood runs out the Building Site waits.
- **Erasing a Zone** stops new construction there. Buildings already standing stay as they are in this milestone; dismantling comes in milestone 2.

### Movement and Trails

- Pathfinding runs on the hidden grid. Water and Building footprints are impassable; slope raises the cost; Trail wear lowers it.
- Each Villager adds wear to the cells it walks on. Wear decays over time. Above a threshold the cell counts as a Trail and walking on it is faster.

### Rendering and controls

- Terrain as a mesh from the height field, with a water surface at the water level.
- Zones and Trails drawn as soft-edged tints on the ground, so the cells do not show.
- Placeholder shapes for Villagers, trees, bushes, Buildings, and Building Sites, drawn with instancing so the same code can later hold 300 Villagers.
- Lighting follows the clock.
- Camera: pan, rotate, zoom with mouse and keyboard.
- Game text goes through a translation table with Italian and English from the first string; the default follows the browser language.

### Starting values

All live in the settings object and are meant to be tuned by playing.

| Setting | Starting value |
| --- | --- |
| Starting Villagers | 10 adults |
| Camp starting stock | 40 Wood, 40 Berries |
| Home cost / room | 10 Wood / 4 Villagers |
| Woodcutter's hut cost / Job places | 8 Wood / 2 (the first is free when Wood is lacking) |
| Gatherer's hut cost / Job places | 8 Wood / 4 (the first is free when Wood is lacking) |
| Building time, for one Villager | Home 90 s, huts 60 s; at most 3 build together |
| Shortest time in the same work | 1 Day |
| Worth leaving a hut for | another work needed more by at least half of all it wants |
| Laborers wanted | 1 for every 3 units waiting to be carried, and 1 for each Building Site ready to be built |
| Between a finished hut and the next of its type | at least 1 Day |
| Work radius / plants a hut needs within it | woodcutter 30 m / 12 trees, gatherer 50 m / 3 bushes |
| Time to gather one unit | Wood 12 s, Berries 6 s |
| Wood shortage | fewer than 20 Wood to spare |
| Food shortage | fewer than 3 Berries per Villager |
| Tree back after felling | 4 Days |
| Berry bush | 12 Berries, full again 2 Days after it is emptied |
| Day length at 1x | 240 s, last 80 s night |
| Carry capacity | 1 unit |
| Walking speed | 1.8 m/s, 1.4 times as fast on a Trail |
| From just fed to starving | 3 Days; a unit of Berries lasts a Day and a half |
| Starving speed | half |

## Testing Decisions

- **One seam: the Simulation interface.** Tests create a world from a seed and settings, submit Interventions, advance steps, and assert on the state that comes out. They never reach into the simulation's inner parts, so pathfinding, decision scoring, and map generation can be rewritten freely as long as the outcomes hold.
- **A good test here** states a behaviour the Player could observe, in glossary terms, over a span of game time. Examples of the kind intended:
  - With a Housing Zone painted and Wood in the Camp, at least one Home stands after two Days.
  - With no Housing Zone, no Home is ever started.
  - With a Foraging Zone and a Wood shortage, a woodcutter's hut is built, gets workers, and the Camp's Wood rises.
  - A Villager's hunger falls after it eats, and the Camp holds one fewer unit of Berries.
  - With no food anywhere, Villagers become starving and none dies.
  - At night every Villager ends up at its Home or the Camp; in the morning those with a Job are back at work.
  - Cells between the Camp and a busy hut become a Trail; a Trail no one walks fades.
  - No Building overlaps another, stands on water, or stands outside a matching Zone.
  - The same seed and the same Interventions at the same steps give an identical state.
- **Settings shorten tests.** Tests pass settings with short Days and cheap Buildings rather than stepping through real-length Days.
- **Not tested automatically:** Renderer, Controls and HUD, Game loop. They are checked by hand in the browser. The Game loop's step arithmetic is kept trivial for this reason.
- **Prior art:** none; the repo has no code yet. These tests set the pattern for later milestones.

## Out of Scope

Everything below is decided in `docs/game-design.md` and belongs to later milestones:

- Zone Types other than Housing and Foraging; Resources other than Wood and Berries; hunting; Storehouses; Markets (milestone 2).
- Dismantling Buildings when a Zone is erased or repainted (milestone 2).
- Seasons, Weather, ageing, couples, births, death, burial, Disease, Extinction, score, saves (milestone 3).
- Faith, Phenomena, terrain raising and lowering, Interventions on Buildings, the inspection panel and "why nothing is built here" (milestone 4).
- Light as protection, Creatures, Dens, Outlaws, Soldiers, Rally Points (milestone 5).
- Other Peoples, Rival Deities, Known World and its fog, Traces, Territory, Tension, trade, Raids, Game Modes (milestone 6).
- The "distance from Home" Need.
- Real 3D models, sound, touch devices, automated browser tests.

## Further Notes

- **Scale.** This milestone has 10 Villagers, but the target is 100 to 300 at 4x. Before closing the milestone, run the simulation once with 300 Villagers created through the settings and note the time per step, so that any performance problem is known before milestone 2.
- **Git.** Per the project rules, the milestone gets its own branch and ends with a commit.
- **Glossary.** This spec introduces Building Site, now in `GLOSSARY.md`. "Woodcutter's hut" and "gatherer's hut" are Building types, not glossary terms.
- **Jobs arrive early.** `docs/game-design.md` lists Jobs under milestone 2. This milestone includes them for the two huts only, because without them no Wood or Berries would be gathered; milestone 2 extends them to every Building.
