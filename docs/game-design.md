# Not My Hero: game design

The decisions taken so far on what the game is and how it works. Terms in capitals are defined in [GLOSSARY.md](../GLOSSARY.md); the reasons behind the hard-to-reverse choices are in [docs/adr/](adr/). Numbers are starting values, to be adjusted by playing.

## The game in short

A single-player 3D city builder for desktop browsers, set in the early Middle Ages, inspired by Foundation and The Settlers II. The Player is an invisible Deity. It never places Buildings: it paints Zones, and the Villagers decide what to build, where, and when. The aim is to survive as long as possible.

## The Player

The Player acts only through Interventions.

| Intervention | What it does | Cost |
| --- | --- | --- |
| Paint a Zone | Says where Villagers may build, and for what use | Free |
| Phenomenon | Fire, rain, hail; raise or lower the terrain | Faith |
| Close a Building | Its workers leave and become Laborers | Faith |
| Destroy a Building | Removes it at once | Faith |
| Force a Building | The Player picks the type inside a Zone; Villagers choose where and when | Faith |
| Rally Point | Marks a place for Soldiers to hold; optional | A lot of Faith |

**Faith.** Living Villagers generate it, more when they are fed, rested, and healthy. A small minimum flow is guaranteed while at least one Villager is alive. A Shrine raises the Faith of the Villagers living around it.

**Time.** Real time, with pause and speeds (1x, 2x, 4x). Interventions are allowed while paused.

**Readability.** The Player can click a Villager or a Building to see its state, its Needs, and what it is "thinking". Every Zone says why nothing is being built there (for example "no wood", "no need").

## Game Modes

| Mode | The Player acts on | Faith | End |
| --- | --- | --- | --- |
| Protector | Its own People, inside that People's Territory | Limited | Extinction of its People |
| Creator | Every People, all terrain | Limited | Extinction of all Peoples |
| Sandbox | Every People, all terrain | Unlimited | None, no score |

The score is the time survived. In Protector the Player sees only its People's Known World: current where Villagers are, as last seen elsewhere, black where nobody has been. In Creator and Sandbox it sees everything.

## World

- **Map.** Generated from a seed (same seed, same map), square, about 1 km per side, with hills, woods, deposits, and Dens. The edges cannot be crossed.
- **Water.** Wherever the terrain is below a fixed level. Lowering the terrain creates moats and lakes.
- **Terrain.** Free-form to the eye, with a hidden fine grid underneath (ADR 0001).
- **Start.** Each People begins with a Camp and about 10 adult Villagers.
- **Territory.** The area around a People's Buildings. It limits where a Deity may act in Protector. Villagers may go anywhere.
- **Trails.** They appear where Villagers walk often, speed up walking, and fade when unused. Nobody draws roads.

### Time scale (at 1x)

| Unit | Length |
| --- | --- |
| Day | 4 real minutes |
| Season | 4 days |
| Year | 16 days (about 64 minutes) |
| Life of a healthy Villager | about 4 years |
| Adulthood | at 1 year |

### Weather

Rain, hail, and fire also happen on their own, depending on the Season. A Phenomenon is the same event, unleashed on demand. Each has a useful side and a harmful one.

| Event | Useful | Harmful |
| --- | --- | --- |
| Rain | Puts out fires, helps crops | |
| Fire | Clears land, drives Creatures away | Burns Buildings |
| Hail | Hurts invaders | Ruins crops |
| Terrain change | Walls and moats | Destroys whatever stands on it |

## Zones and building

Seven Zone Types: Housing, Farming, Crafting, Mining, Foraging, Training, Sacred. Zones are painted with a free-form brush; each point has one Zone Type, and painting over replaces it.

**Who starts a construction.**
- A Home is started by Villagers who have none, for example a new couple.
- Every other Building is started by the People's most urgent shortage that the Zone can answer (no planks: a sawmill).
- The first woodcutter's hut and the first gatherer's hut are free when Wood is lacking: a People that has none and not enough Wood for one builds it without Wood. It still needs time, and trees or bushes. Otherwise a People that has used up its Wood could never build again, or would starve for lack of 8 Wood.
- A hut goes up only where there is enough to gather around it, and only when the last one of its type is full and has not ended the shortage within a Day.

**Where.** Each free spot in the Zone gets a score: better if flat, close to what that Building needs (trees for a woodcutter, a Storehouse, Trails), and not crowded against other Buildings.

**Repainting.** When a Zone is erased or repainted, Villagers dismantle the Buildings that no longer belong and recover part of the Resources.

## Resources

Resources are physical: they sit at a precise place and Villagers carry them by hand between gathering spots, Storehouses, Buildings, and building sites. Food is eaten as it is and does not spoil.

| Resource | Kind | Comes from | Zone Type |
| --- | --- | --- | --- |
| Wood | Raw | Woodcutter | Foraging |
| Meat | Raw | Hunter | Foraging |
| Berries | Raw | Gatherer | Foraging |
| Herbs | Raw | Gatherer | Foraging |
| Stone | Raw | Quarry | Mining |
| Iron Ore | Raw | Mine | Mining |
| Fruit | Raw | Orchard | Farming |
| Vegetables | Raw | Vegetable garden | Farming |
| Planks | Processed | Sawmill, from Wood | Crafting |
| Cut Stone | Processed | Stonecutter, from Stone | Crafting |
| Iron | Processed | Forge, from Iron Ore and Wood | Crafting |

Other Buildings: Storehouse and Market (Crafting), Home (Housing), training camp (Training), Graveyard and Shrine (Sacred).

**Seasons.** Herbs in spring and summer; Berries in summer; Vegetables from spring to autumn; Fruit in autumn. In winter nothing grows: the People lives on stores and hunting.

Possible later additions, not planned yet: grain, flour, and bread; tools made of Iron and required by Jobs; food spoilage; remedies from an herbalist; clothes and cold.

## Villagers

- **Scale.** 100 to 300 Villagers on a map, all Peoples together.
- **Decisions.** Each Villager acts on its most urgent Need: hunger, tiredness, distance from Home, work. At night Villagers go Home and rest. The approach is in ADR 0003.
- **Knowledge.** One Known World per People, shared at once. Villagers also leave Traces about Resources and dangers.
- **Exploration.** It happens by itself: hunters, gatherers, and woodcutters go where the Resources are, and idle Laborers wander past the edge of the Known World. There is no explorer Job.
- **Jobs.** Adults with a place of work in a Building have a Job; the others are Laborers, who carry and build. They change work on their own as the needs of the People change: to the good that is short, or to carrying when goods pile up where they are gathered. Whoever takes up a work, that of a Laborer included, stays with it for at least one Day.
- **Life cycle.** Two adults of the same People form a stable couple. A couple has children only if it has a Home, so the number of Homes limits growth. Children do not work.
- **Death.** Laborers carry the dead to a Graveyard. Without one, the dead stay where they fell and spread Disease.
- **Disease.** A Villager is healthy or sick. Contagion passes by closeness (same Home, same workplace) and starts more easily in winter and early spring and near unburied dead. The sick stay Home, weaken, and may die; they recover sooner if someone brings them Herbs from the Storehouse.

## Night and threats

- **Light.** It comes from fires (hearths in Buildings, bonfires, torches), which burn Wood. Staying safe at night is a running cost.
- **Creatures.** Real animals of the time: wolf packs, bears, boars. They live in Dens in the wild, come out at night, avoid Light, and can be thinned out by hunting.
- **Outlaws.** Thieves steal from Storehouses and run; Assassins kill isolated Villagers. Light and Soldiers deter both.
  - Outsiders arrive at night from the edges of the map, drawn by wealth.
  - A Villager left hungry too long leaves its People for good and becomes a Thief: it no longer generates Faith and steals from anyone, its old People included. It may be taken back when the People has plenty of food again. Assassins are always outsiders.
- **Combat.** Automatic and simple: every being has health and strength. Soldiers guard and patrol on their own and attack the threats they see; other Villagers run Home. The Player never commands troops; the only lever is the Rally Point.

## Several Peoples

- Each People the Player does not guide has a Rival Deity, under the same rules as the Player (Zones first, Phenomena later).
- **Tension** between two Peoples rises with thefts, killings, touching Territories, and scarcity, and falls with trade. No Deity declares war or peace.
- **Trade** (low Tension). Barter through Markets, without money: a Villager carries surplus to the other People's Market and brings back what is missing.
- **Raids** (high Tension). Groups of Soldiers go to the rival village, fight whoever resists, steal from Storehouses, and return. They never conquer Buildings or Territory. Rarely they set fires; doing so costs the raiders energy and hunger, so they do not do it every time.

## Technology

- TypeScript, Three.js for 3D, Vite to run and bundle. No full game engine.
- Simulation separate from rendering, in fixed steps, with seeded randomness (ADR 0002).
- Desktop browsers only, mouse and keyboard. Game text in Italian and English from the start.
- Saves in the Player's browser (autosave plus manual saves), together with survival records. No accounts, no server (ADR 0004).
- Look: painterly and warm, after [gfx/reference_1.png](gfx/reference_1.png): golden light, dark firs among green and golden trees, timber houses under red tiles, hills in the haze. The picture is a direction, not something to match exactly.
  - Every shape and texture is made by code when the game starts, so there are no model or image files to load.
  - The land beyond the edges of the map, the small stones, the grass and the smoke are looks only: the Simulation knows nothing about them. Nothing that would look like a game fact, such as a castle or a boat, is drawn unless it is one.
  - Frame time is measured before and after a change to the look: at 3440x1440 on an Apple M4 a frame takes about 3 to 8 ms.

## Milestones

1. **A village that lives.** Generated map, camera, one People with a Camp and 10 Villagers, brush for Housing and Foraging Zones, hunger and tiredness, day and night, Wood and Berries carried by hand, Homes built by those who have none, Jobs in the two huts that bring the Wood and the Berries, Trails. No threats, Seasons, Faith, Disease, or other Peoples.
2. **Full economy.** All Zone Types, the full Resource list, Jobs in every Building, Storehouses, dismantling after repainting.
3. **Time and survival.** Seasons, Weather, ageing and births, death and burial, Disease, Extinction, score, saves.
4. **Faith and Interventions.** Phenomena, terrain, Interventions on Buildings, inspection panel.
5. **Night.** Light, Creatures, Outlaws, Soldiers, Rally Points.
6. **Other Peoples.** Known World and its fog, Rival Deities, Tension, trade, Raids, Game Modes.
