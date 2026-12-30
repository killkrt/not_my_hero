# 01: Generated map on screen

**What to build:** The Player opens the game in a desktop browser and sees a map generated from a seed: hills, water wherever the land is below a fixed level, woods, and berry bushes. The Player moves the camera freely over it. This ticket also sets up the project and the four-module shape from the spec (Simulation, Renderer, Controls and HUD, Game loop), with the Simulation runnable and tested without a browser.

Read first: `../spec.md` (sections "Shape", "Simulation interface", "Hidden grid", "Map generation", "Testing Decisions"), `GLOSSARY.md`, and ADRs 0001 and 0002 in `docs/adr/`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The project runs and builds with TypeScript (strict), Vite, Three.js, Vitest, and npm; one command starts the game, one runs the tests.
- [ ] A world is created from a seed and a settings object; all tuning numbers live in the settings, with defaults.
- [ ] The Simulation has no dependency on Three.js, the DOM, the system clock, or any global random source.
- [ ] The map is 1024 × 1024 cells of 1 m, with a height per cell and a fixed water level.
- [ ] Trees stand in clusters (woods) and berry bushes are scattered, all on dry land, at free positions.
- [ ] The same seed gives an identical map; different seeds give different maps (tested).
- [ ] The seed can be chosen by the Player (for example from the address bar) and is shown, so a map can be replayed.
- [ ] The terrain is drawn as a mesh with a water surface, with no visible grid; trees and bushes are drawn as placeholder shapes with instancing.
- [ ] The camera pans, rotates, and zooms with mouse and keyboard, and cannot leave the map.
- [ ] The Game loop advances the Simulation in fixed steps, with a cap on steps per frame.
- [ ] Rendering reads the Simulation state and holds no game facts of its own.
