# 05: Hunger and tiredness

**What to build:** Villagers have two Needs and act on the most urgent one. A hungry Villager walks to the Camp and eats Berries from its stock. A tired Villager rests at the Camp. At night Villagers stop what they are doing and go to rest; in the morning they get up again. When the Camp has no food, Villagers become starving: they move at reduced speed but keep going and never die. The Player sees how many Berries the Camp holds.

Homes do not exist yet, so every Villager rests at the Camp in this ticket.

Read first: `../spec.md` (sections "Villager decisions", "Starting values", user stories 44 to 51, 55, 56), `GLOSSARY.md`, ADR 0003.

**Blocked by:** 02, 03

**Status:** ready-for-agent

- [ ] Each Villager has a hunger level and a tiredness level, exposed in the state.
- [ ] Each Villager picks its activity by urgency score: eat, rest, or idle for now. The scoring is built so later tickets can add activities (Job, haul, build).
- [ ] Hunger rises steadily. A hungry Villager goes to the Camp and eats one unit of Berries: its hunger falls and the Camp holds one fewer unit (tested).
- [ ] Tiredness rises while awake. A tired Villager rests at the Camp and its tiredness falls (tested).
- [ ] At night every Villager goes to the Camp and rests; in the morning they are active again (tested).
- [ ] With no Berries at the Camp, Villagers become starving: speed is reduced by the setting, the state marks them as starving, and none dies however long it lasts (tested).
- [ ] A starving Villager returns to normal after eating (tested).
- [ ] All rates and thresholds come from the settings.
- [ ] The status display shows the Berries at the Camp.
- [ ] A starving Villager is visibly different on screen (for example a different colour).
