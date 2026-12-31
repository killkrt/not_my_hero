import { Build } from './build';
import { Bushes } from './bushes';
import { foundCamp } from './camp';
import { createClock } from './clock';
import { Construction, isHut } from './construction';
import { createGrid } from './grid';
import { Haul } from './haul';
import { Homes } from './homes';
import { Huts } from './huts';
import type { Intervention } from './interventions';
import { Jobs } from './jobs';
import { generateMap } from './mapgen';
import { Eat, Rest } from './needs';
import { Pathfinder } from './pathfinding';
import { createRandom } from './random';
import { resolveSettings } from './settings';
import type { DeepPartial, Settings } from './settings';
import type { Building, WorldState } from './state';
import { Shortages } from './shortages';
import { SiteChooser } from './siteChoice';
import { TrailField } from './trails';
import { Villagers } from './villagers';
import { Work } from './work';
import { WorkChoice } from './workChoice';
import { Woods } from './woods';
import { createZoneField, NO_ZONE, stampZone, zoneCodes } from './zones';

/**
 * A running world. Together with `createWorld`, this is the whole Simulation
 * interface: create, submit an Intervention, advance, read the state.
 */
export interface World {
  /**
   * Read the state. It is read-only for everyone but the Simulation, and it is
   * always current: the same object shows the world after every step.
   */
  readonly state: WorldState;
  /** Advance the world by exactly one fixed step. */
  advance(): void;
  /**
   * Submit an Intervention. It takes effect at once, without waiting for the
   * next step, so it also works while the game is paused.
   */
  submit(intervention: Intervention): void;
}

/** The state as the Simulation itself sees it: the same facts, but writable. */
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/**
 * Create a world from a seed and settings. Settings left out take their
 * default. The same seed and settings always give the same world.
 */
export function createWorld(seed: number, settings: DeepPartial<Settings> = {}): World {
  const resolved = resolveSettings(settings);
  const random = createRandom(seed);
  const map = generateMap(resolved.map, random);
  const clock = createClock(resolved.clock, resolved.stepSeconds);
  const grid = createGrid(resolved.map, map.heights);
  const woods = new Woods(map.trees, grid, resolved.plants, resolved.stepSeconds);
  const bushes = new Bushes(map.berryBushes, resolved.plants, resolved.stepSeconds);
  const zones = createZoneField(grid);

  const buildings: Building[] = [];
  const camp = foundCamp(buildings.length, resolved.camp, resolved.map, grid, map.trees, map.berryBushes, random);
  const trails = new TrailField(resolved.trails, resolved.stepSeconds, grid);
  const pathfinder = new Pathfinder(grid, resolved.movement, trails);
  const villagers = new Villagers(
    resolved.villagers,
    resolved.stepSeconds,
    grid,
    pathfinder,
    trails,
    random,
    resolved.needs,
  );
  /** Lets the People start new Buildings. Without a Camp there is no People. */
  let decideWhatToBuild = (): void => {};
  /** Lets the Villagers change work. */
  let chooseWork = (): void => {};
  if (camp) {
    buildings.push(camp);
    const siteChooser = new SiteChooser(
      resolved.construction,
      resolved.trails,
      grid,
      zones,
      camp,
      buildings,
      () => [woods.standing, bushes.plants],
      random,
    );
    /** What the workers of each hut type gather. */
    const harvests = { woodcuttersHut: woods, gatherersHut: bushes };
    const construction = new Construction(
      resolved.buildings,
      grid,
      siteChooser,
      harvests,
      buildings,
      (building) => {
        if (isHut(building)) huts.open(building);
        else homes.open(building);
      },
      (footprint) => villagers.makeWay(footprint),
    );
    const stepsBetweenStarts = Math.round(resolved.construction.secondsBetweenStarts / resolved.stepSeconds);
    const stepsIn = (days: number) => Math.round((days * resolved.clock.dayLengthSeconds) / resolved.stepSeconds);
    const homes = new Homes(villagers.list, construction, clock.state, stepsBetweenStarts);
    const shortages = new Shortages(resolved.shortages, camp, construction, villagers.list, resolved.needs.hungryAt);
    const jobs = new Jobs(villagers.list);
    const workChoice = new WorkChoice(
      resolved.jobs,
      stepsIn(resolved.jobs.daysInSameWork),
      villagers.list,
      jobs,
      shortages,
      construction,
      camp,
      clock.state,
    );
    const huts = new Huts(
      shortages,
      construction,
      jobs,
      workChoice,
      clock.state,
      stepsBetweenStarts,
      stepsIn(resolved.construction.daysBetweenHuts),
    );
    villagers.settle(camp, resolved.camp.clearingRadius, [
      new Eat(resolved.needs, camp, villagers),
      new Rest(resolved.needs, camp, villagers, clock.state, homes),
      new Work(
        resolved.jobs,
        resolved.construction.deliverUrge,
        resolved.needs,
        resolved.buildings,
        resolved.stepSeconds,
        jobs,
        harvests,
        grid,
        villagers,
      ),
      new Build(resolved.construction, resolved.needs, resolved.stepSeconds, construction, shortages, villagers),
      new Haul(resolved.construction, shortages, camp, jobs.huts, villagers),
    ]);
    decideWhatToBuild = () => {
      shortages.advance();
      huts.advance();
      homes.advance();
    };
    chooseWork = () => workChoice.advance();
  }

  const state: Mutable<WorldState> = {
    step: 0,
    clock: clock.state,
    terrain: { size: resolved.map.size, heights: map.heights, waterLevel: resolved.map.waterLevel },
    trees: woods.standing,
    berryBushes: bushes.current,
    walkBlocked: grid.walkBlocked,
    buildBlocked: grid.buildBlocked,
    zones,
    buildings,
    villagers: villagers.list,
    trails: trails.state,
  };

  return {
    state,
    advance() {
      state.step += 1;
      clock.setStep(state.step);
      woods.advance();
      bushes.advance();
      decideWhatToBuild();
      villagers.advance();
      chooseWork();
      trails.advance();
      state.trees = woods.standing;
      state.berryBushes = bushes.current;
    },
    submit(intervention) {
      const { x, y, radius } = intervention;
      switch (intervention.kind) {
        case 'paintZone':
          stampZone(zones, state.terrain, x, y, radius, zoneCodes[intervention.zoneType]);
          break;
        case 'eraseZone':
          stampZone(zones, state.terrain, x, y, radius, NO_ZONE);
          break;
      }
    },
  };
}
