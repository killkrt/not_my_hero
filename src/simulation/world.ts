import { Build } from './build';
import { foundCamp } from './camp';
import { createClock } from './clock';
import { Construction } from './construction';
import { createGrid } from './grid';
import { Haul } from './haul';
import { Homes } from './homes';
import type { Intervention } from './interventions';
import { generateMap } from './mapgen';
import { Eat, Rest } from './needs';
import { Pathfinder } from './pathfinding';
import { createRandom } from './random';
import { resolveSettings } from './settings';
import type { DeepPartial, Settings } from './settings';
import type { Building, WorldState } from './state';
import { SiteChooser } from './siteChoice';
import { TrailField } from './trails';
import { Villagers } from './villagers';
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
  if (camp) {
    buildings.push(camp);
    const siteChooser = new SiteChooser(
      resolved.construction,
      resolved.trails,
      grid,
      zones,
      camp,
      buildings,
      [map.trees, map.berryBushes],
      random,
    );
    const construction = new Construction(
      resolved.buildings,
      grid,
      siteChooser,
      buildings,
      (building) => {
        if (building.type === 'home') homes.open(building);
      },
      (footprint) => villagers.makeWay(footprint),
    );
    const stepsBetweenStarts = Math.round(resolved.construction.secondsBetweenStarts / resolved.stepSeconds);
    const homes = new Homes(villagers.list, construction, clock.state, stepsBetweenStarts);
    villagers.settle(camp, resolved.camp.clearingRadius, [
      new Eat(resolved.needs, camp, villagers),
      new Rest(resolved.needs, camp, villagers, clock.state, homes),
      new Build(resolved.construction, resolved.needs, resolved.stepSeconds, construction, villagers),
      new Haul(resolved.construction, construction, camp, villagers),
    ]);
    decideWhatToBuild = () => homes.advance();
  }

  const state: Mutable<WorldState> = {
    step: 0,
    clock: clock.state,
    terrain: { size: resolved.map.size, heights: map.heights, waterLevel: resolved.map.waterLevel },
    trees: map.trees,
    berryBushes: map.berryBushes,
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
      decideWhatToBuild();
      villagers.advance();
      trails.advance();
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
