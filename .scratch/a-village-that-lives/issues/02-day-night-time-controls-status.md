# 02: Day and night, time controls, status display

**What to build:** The world has a clock. The light changes through dawn, day, dusk, and night; a Day lasts 4 real minutes at normal speed. The Player can pause and run the game at 1x, 2x, and 4x, and sees a small status display with the day number and the time of day, in Italian or English.

Read first: `../spec.md` (sections "Clock", "Rendering and controls", user stories 9, 53 to 57, 62 to 65, 68), `GLOSSARY.md`, ADR 0002.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] The Simulation state exposes day number, time of day, and whether it is night; the last third of each Day is night (tested).
- [x] Day length comes from the settings; tests use short Days.
- [x] Lighting follows the clock through dawn, day, dusk, and night.
- [x] Pause, 1x, 2x, and 4x work from on-screen controls and from the keyboard.
- [x] Speed only changes how many fixed steps run per frame: the same number of steps gives the same state at any speed (tested at the Simulation seam by stepping).
- [x] The camera keeps working while paused.
- [x] A status display shows the day number and time of day.
- [x] All game text goes through a translation table with Italian and English; the default follows the browser language and the Player can switch.

## Comments

Implementation notes (ticket 02):

- **How the untested modules were checked.** Lighting, time controls, status display and language switch were driven in headless Chrome (production build, plus a load check on the dev server), with no console errors. A whole Day was watched at 4x with screenshots at sunrise, dawn, day, dusk, sunset, twilight, night and the next sunrise. Pause, 1x, 2x and 4x were driven from the keyboard and from the buttons, and the game time shown was measured against real time (30, 60 and 120 game minutes per 5 real seconds; 0 while paused). The camera was moved with the keys while paused. The language was checked with an English and an Italian browser, and switched both ways. No human has played it by hand yet.
- **Where a Day starts.** A Day starts at sunrise (time of day 0) and ends with its night, so the day number changes at sunrise, not at midnight. The status display shows the time of day as a 24-hour clock with sunrise at 06:00: with the default settings the night runs from 22:00 to 06:00.
- **Extra state beyond the spec's list.** `state.clock.nightStart` is the time of day at which the night begins (2/3 by default). The Renderer needs it to fade the light towards the night without holding a game fact of its own.
- **Settings.** A new `clock` group: `dayLengthSeconds` (240) and `nightLengthSeconds` (80), in game time. Both are rounded to whole steps.
- **Keys.** Space pauses and resumes; 1, 2 and 4 pick the speed with the same number, and also resume. Ticket 04 was being built at the same time: if its brush keys use the same digits, one of the two has to move.
- **Language switch.** `src/controls/i18n.ts` now holds the current language. Text that stays on screen must be set inside `followLanguage`, or read `translate(key)` again when redrawn; text set once with `browserLanguage()` will not follow the switch. The choice is not saved: each visit starts in the browser's language.
- **Speed test.** The Simulation has no notion of speed or frames, so the test for "same steps, same state at any speed" can only group the same steps in frames of 1, 2 and 4 and compare the states. It guards against a later change that makes a step depend on how it was batched.
