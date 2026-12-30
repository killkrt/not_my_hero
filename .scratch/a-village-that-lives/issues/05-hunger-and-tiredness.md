# 05: Hunger and tiredness

**What to build:** Villagers have two Needs and act on the most urgent one. A hungry Villager walks to the Camp and eats Berries from its stock. A tired Villager rests at the Camp. At night Villagers stop what they are doing and go to rest; in the morning they get up again. When the Camp has no food, Villagers become starving: they move at reduced speed but keep going and never die. The Player sees how many Berries the Camp holds.

Homes do not exist yet, so every Villager rests at the Camp in this ticket.

Read first: `../spec.md` (sections "Villager decisions", "Starting values", user stories 44 to 51, 55, 56), `GLOSSARY.md`, ADR 0003.

**Blocked by:** 02, 03

**Status:** ready-for-agent

- [x] Each Villager has a hunger level and a tiredness level, exposed in the state.
- [x] Each Villager picks its activity by urgency score: eat, rest, or idle for now. The scoring is built so later tickets can add activities (Job, haul, build).
- [x] Hunger rises steadily. A hungry Villager goes to the Camp and eats one unit of Berries: its hunger falls and the Camp holds one fewer unit (tested).
- [x] Tiredness rises while awake. A tired Villager rests at the Camp and its tiredness falls (tested).
- [x] At night every Villager goes to the Camp and rests; in the morning they are active again (tested).
- [x] With no Berries at the Camp, Villagers become starving: speed is reduced by the setting, the state marks them as starving, and none dies however long it lasts (tested).
- [x] A starving Villager returns to normal after eating (tested).
- [x] All rates and thresholds come from the settings.
- [x] The status display shows the Berries at the Camp.
- [x] A starving Villager is visibly different on screen (for example a different colour).

## Comments

Implementation notes (ticket 05):

- **How the untested modules were checked.** The dev server was driven in headless Chrome (seed 1, after merging ticket 04), with no console errors. With the default settings at 4x: all Villagers beside the Camp at night, strolling again in the morning, "Berries at the Camp" down from 40 to 30 after they ate. Starving takes days with the defaults, so it was looked at in a second run with the served settings changed (6 Berries, hunger 12 times faster): Villagers turn red one by one as they starve, with the label in both languages. The red was not looked at by night. No human has played it by hand yet.
- **Adding an activity to the scoring.** Add its name to `VillagerActivity` (`state.ts`), write a class that implements `Activity` (`activities.ts`; `Eat` and `Rest` in `needs.ts` are the examples), and list it in `Villagers.settle`. `urgency(villager)` says how much the Villager wants it now (0 or less: not at all); `act(villager, errand)` does it for one step and returns the exertion. At every step the highest urgency wins, the first in the list on a tie, and idle when none is above 0.
- **The urgency scale.** A pressing Need scores its own level, from its threshold up to 1: eat from `hungryAt` (0.5), rest from `tiredAt` (0.7). Night lifts rest above everything (`nightRestUrge`, 1.5). So haul, build and Job must score above 0 and below 0.5 to give way to Needs. The night comes before hunger too: a hungry Villager sleeps and eats in the morning.
- **Changing activity** drops the route being walked, and nothing else: an activity is not told that it was interrupted. One that holds something (a carried unit, a reserved Building Site) has to keep it on the Villager, or add a hook for it.
- **Going to a Building.** `walker.goBeside(villager, errand, building)`, called at every step, walks there and returns true once the Villager stands beside it. Finish going to one Building before asking for the next. When there is no route it tries again at the next step, which is costly for a place that cannot be reached (see "Step time" in ticket 03): do not send Villagers to such places.
- **Tiredness by exertion.** `act` returns an `Exertion`; `passNeeds` in `needs.ts` turns it into a rate. Working (07) and resting at Home (06) are one more value each, with a setting each.
- **Starving.** `starvingSpeedFactor` slows walking, in `walkSpeed()`. Building and other work must apply it too when they arrive: the spec says a starving Villager also works slowly.
- **Taking Resources.** `takeResource(building, resource)` in `stock.ts` takes one unit, or returns false. With no Berries at the Camp, eating scores 0, so starving Villagers get on with other things.
- **State and settings.** A Villager has `hunger`, `tiredness` (0 to 1) and `starving`; its activity can also be `eat` or `rest`, the walk there included. New settings group `needs`, plus `villagers.besideDistance`. The spec only gives the starving speed (half); the other numbers are a first guess, at about one unit of Berries per Villager per Day, so the starting 40 last about four Days.
- **Eating takes no time**: the Berries go as soon as the Villager is beside the Camp. As all hungers rise at the same rate, most Villagers eat at about the same time.
