# 04: Zone brush

**What to build:** The Player picks a Zone Type (Housing or Foraging) or the eraser, sets the brush size, and paints free-form Zones on the land. Each Zone Type shows in its own colour as a soft-edged tint on the ground. Painting over replaces; the eraser removes. Painting is free, works while paused, and never covers water. Nothing is built yet: this ticket delivers the permission, later tickets the building.

Read first: `../spec.md` (sections "Simulation interface", "Hidden grid", "Rendering and controls", user stories 13 to 22), `GLOSSARY.md`, ADR 0001.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] The Simulation accepts two Interventions: paint a stroke (centre, radius, Zone Type) and erase a stroke (centre, radius).
- [x] A paint stroke sets the Zone Type of every land cell within the radius; water cells are never zoned (tested).
- [x] Painting over a Zone replaces its Zone Type; erasing clears it (tested).
- [x] An Intervention takes effect when submitted, without waiting for a step, so painting works while paused.
- [x] The state exposes the Zone field.
- [x] The Player can choose Housing, Foraging, or the eraser, and change the brush size, with on-screen controls and the keyboard.
- [x] A brush cursor on the ground shows where and how large the stroke will be; dragging paints continuously.
- [x] Each Zone Type has its own colour; Zone edges look soft and the cells do not show.
- [x] Painting and moving the camera do not interfere with each other.
- [x] Control labels are in Italian and English through the translation table (if ticket 02 is done; otherwise add the table here).
- [x] There is no control that places a Building.

## Comments

Implementation notes (ticket 04):

- **How the untested modules were checked.** The brush, the brush bar, the Zone tints and the brush cursor were driven in headless Chrome with synthetic mouse and keyboard input (dev server and production build, after merging tickets 02 and 03), with no console errors, and judged from screenshots: tool picked by key and by button, size changed by key and by slider, drag painting, painting over, erasing, a stroke across a shore, painting while paused (the clock stood still), camera rotate, pan and zoom with a tool picked (nothing painted), a stroke held while the camera moved with the keys, edges seen from very close and from far, Zones at night, Zones painted and erased around the Camp with the Villagers strolling over them, and both languages through the language switch. No human has played it by hand yet, so how the brush *feels* (sizes, colours, strength of the tint) is untested.
- **Not checked in a browser.** The rule that a fast drag over a ridge leaves the hidden far side unpainted was not exercised, the frame rate while dragging the largest brush was not measured, and a ground tint with a single colour (see below) has never been drawn.
- **Simulation interface.** `world.submit(intervention)` with `{ kind: 'paintZone', x, y, radius, zoneType }` and `{ kind: 'eraseZone', x, y, radius }`. A stroke reaches every cell whose centre is within the radius; a water cell is one whose height is below the water level.
- **State.** The Zone field lives in the hidden grid of ticket 03 (`grid.zones`), beside the blocked fields. `state.zones.cells` holds one code per cell, row by row (`NO_ZONE` = 0, the others in `zoneCodes`); `zoneTypeAt(state, x, y)` reads it at a ground position. `state.zones.revision` goes up each time a cell changes: it is beyond the spec's list, and lets the Renderer (and later a search for building spots) know when to look at the cells again.
- **Settings.** None added: the Simulation has no tuning number for Zones. The brush size limits (2 to 60 m, 12 m at start) are constants of the Controls, like the camera's.
- **The brush starts put away.** No tool is picked when the game opens, so a click on the map paints nothing until the Player picks Housing, Foraging or the eraser. Picking the tool in use again, or Esc, puts the brush away. The ticket did not ask for this; it avoids painting by accident.
- **Keys.** H Housing, F Foraging, R eraser, comma and full stop for the brush size, Esc to put the brush away. They leave alone the camera keys and the time keys of ticket 02 (Space, 1, 2, 4).
- **Italian labels.** The glossary gives no Italian names for the Zone Types; "Abitazioni", "Raccolta" and "Gomma" (eraser) are a first proposal.
- **Zones and the shore.** The tint fades out where the ground goes under water, and the brush cursor lies on the water surface when the pointer is over a lake, where a stroke zones nothing.
- **Ground tints.** `src/renderer/groundTint.ts` draws any per-cell field as a soft-edged tint on the terrain, in one or two colours; the Zones use it through `zonesLayer.ts`. Trails (ticket 09) can make a second tint with one more call and their own `renderOrder`.
