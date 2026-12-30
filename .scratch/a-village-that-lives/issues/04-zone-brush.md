# 04: Zone brush

**What to build:** The Player picks a Zone Type (Housing or Foraging) or the eraser, sets the brush size, and paints free-form Zones on the land. Each Zone Type shows in its own colour as a soft-edged tint on the ground. Painting over replaces; the eraser removes. Painting is free, works while paused, and never covers water. Nothing is built yet: this ticket delivers the permission, later tickets the building.

Read first: `../spec.md` (sections "Simulation interface", "Hidden grid", "Rendering and controls", user stories 13 to 22), `GLOSSARY.md`, ADR 0001.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The Simulation accepts two Interventions: paint a stroke (centre, radius, Zone Type) and erase a stroke (centre, radius).
- [ ] A paint stroke sets the Zone Type of every land cell within the radius; water cells are never zoned (tested).
- [ ] Painting over a Zone replaces its Zone Type; erasing clears it (tested).
- [ ] An Intervention takes effect when submitted, without waiting for a step, so painting works while paused.
- [ ] The state exposes the Zone field.
- [ ] The Player can choose Housing, Foraging, or the eraser, and change the brush size, with on-screen controls and the keyboard.
- [ ] A brush cursor on the ground shows where and how large the stroke will be; dragging paints continuously.
- [ ] Each Zone Type has its own colour; Zone edges look soft and the cells do not show.
- [ ] Painting and moving the camera do not interfere with each other.
- [ ] Control labels are in Italian and English through the translation table (if ticket 02 is done; otherwise add the table here).
- [ ] There is no control that places a Building.
