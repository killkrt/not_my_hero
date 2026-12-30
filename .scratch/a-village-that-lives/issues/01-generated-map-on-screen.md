# 01: Generated map on screen

**What to build:** The Player opens the game in a desktop browser and sees a map generated from a seed: hills, water wherever the land is below a fixed level, woods, and berry bushes. The Player moves the camera freely over it. This ticket also sets up the project and the four-module shape from the spec (Simulation, Renderer, Controls and HUD, Game loop), with the Simulation runnable and tested without a browser.

Read first: `../spec.md` (sections "Shape", "Simulation interface", "Hidden grid", "Map generation", "Testing Decisions"), `GLOSSARY.md`, and ADRs 0001 and 0002 in `docs/adr/`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The project runs and builds with TypeScript (strict), Vite, Three.js, Vitest, and npm; one command starts the game, one runs the tests.
- [x] A world is created from a seed and a settings object; all tuning numbers live in the settings, with defaults.
- [x] The Simulation has no dependency on Three.js, the DOM, the system clock, or any global random source.
- [x] The map is 1024 × 1024 cells of 1 m, with a height per cell and a fixed water level.
- [x] Trees stand in clusters (woods) and berry bushes are scattered, all on dry land, at free positions.
- [x] The same seed gives an identical map; different seeds give different maps (tested).
- [x] The seed can be chosen by the Player (for example from the address bar) and is shown, so a map can be replayed.
- [x] The terrain is drawn as a mesh with a water surface, with no visible grid; trees and bushes are drawn as placeholder shapes with instancing.
- [x] The camera pans, rotates, and zooms with mouse and keyboard, and cannot leave the map.
- [x] The Game loop advances the Simulation in fixed steps, with a cap on steps per frame.
- [x] Rendering reads the Simulation state and holds no game facts of its own.

## Comments

Implementation notes (ticket 01):

- **How the untested modules were checked.** Renderer, Controls and HUD were driven in headless Chrome (dev server and production build): page loads with no console errors, screenshots show terrain, water, woods and bushes, and the camera responds to synthetic keyboard, right-drag, middle-drag and wheel input. No human has played it by hand yet. The Game loop's step arithmetic was checked once with a throwaway script (1x, 4x, paused, one very slow frame capped at 8 steps); it is not covered by a kept test, as the spec decides.
- **"Cannot leave the map"** is implemented as: the point on the ground the camera looks at is kept inside the map, and the camera cannot go below the ground or the water. The camera body itself may hang just outside the edge while looking in from a border.
- **No Three.js in the Simulation** is held by convention and by the folder importing nothing from outside itself; the DOM is ruled out by `tsconfig.simulation.json` (no DOM library), the system clock and `Math.random` by a test. There is no automated guard against a `three` import.
- **Submit an Intervention** is not in the `World` interface yet: this milestone's only Interventions are the brush strokes of ticket 04, which adds it.
- **Translation table.** The HUD already shows two strings (seed label, camera help), so a minimal Italian/English table that follows the browser language was added in `src/controls/i18n.ts`, as the spec asks "from the first string". The language switch is left to ticket 02.
- **Extra state and settings beyond the spec's list.** `state.step` (steps advanced since creation) and `settings.stepSeconds` (0.1 s) exist so the Game loop and later tickets have a fixed step to build on. `settings.map.size` defaults to 1024 and can be lowered in tests for speed.
