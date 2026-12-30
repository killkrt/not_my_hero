# 02: Day and night, time controls, status display

**What to build:** The world has a clock. The light changes through dawn, day, dusk, and night; a Day lasts 4 real minutes at normal speed. The Player can pause and run the game at 1x, 2x, and 4x, and sees a small status display with the day number and the time of day, in Italian or English.

Read first: `../spec.md` (sections "Clock", "Rendering and controls", user stories 9, 53 to 57, 62 to 65, 68), `GLOSSARY.md`, ADR 0002.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The Simulation state exposes day number, time of day, and whether it is night; the last third of each Day is night (tested).
- [ ] Day length comes from the settings; tests use short Days.
- [ ] Lighting follows the clock through dawn, day, dusk, and night.
- [ ] Pause, 1x, 2x, and 4x work from on-screen controls and from the keyboard.
- [ ] Speed only changes how many fixed steps run per frame: the same number of steps gives the same state at any speed (tested at the Simulation seam by stepping).
- [ ] The camera keeps working while paused.
- [ ] A status display shows the day number and time of day.
- [ ] All game text goes through a translation table with Italian and English; the default follows the browser language and the Player can switch.
