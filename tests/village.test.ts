import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { Building, World, WorldState } from '../src/simulation';

/** Steps of 0.1 s in a Day of 240 s. */
const STEPS_PER_DAY = 2400;

interface Position {
  readonly x: number;
  readonly y: number;
}

function campOf(state: WorldState): Building {
  const camp = state.buildings.find((building) => building.type === 'camp');
  if (!camp) throw new Error('this world has no Camp');
  return camp;
}

function metresBetween(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function countAround(plants: readonly Position[], centre: Position, radius: number): number {
  return plants.filter((plant) => metresBetween(plant, centre) <= radius).length;
}

/** The highest and the lowest ground at most `radius` metres from a position. */
function heightsAround({ terrain }: WorldState, { x, y }: Position, radius: number): { highest: number; lowest: number } {
  let highest = -Infinity;
  let lowest = Infinity;
  for (let cy = Math.floor(y - radius); cy <= y + radius; cy++) {
    for (let cx = Math.floor(x - radius); cx <= x + radius; cx++) {
      if (metresBetween({ x: cx + 0.5, y: cy + 0.5 }, { x, y }) > radius) continue;
      const height = terrain.heights[cy * terrain.size + cx];
      highest = Math.max(highest, height);
      lowest = Math.min(lowest, height);
    }
  }
  return { highest, lowest };
}

/** The position with the highest score in the rings around the Camp of these radii, in metres. */
function bestAround(camp: Position, radii: readonly number[], score: (position: Position) => number): Position {
  const around = radii.flatMap((metres) =>
    Array.from({ length: 16 }, (_, index) => {
      const angle = (index / 16) * 2 * Math.PI;
      return { x: camp.x + metres * Math.cos(angle), y: camp.y + metres * Math.sin(angle) };
    }),
  );
  return around.reduce((best, position) => (score(position) > score(best) ? position : best));
}

const FORAGING_RADIUS = 60;
const HOUSING_RADIUS = 20;

/**
 * Paint what a sensible Player would after a look at the map, and nothing else: one Foraging Zone beside the Camp,
 * towards where there are both trees and berry bushes, and one Housing Zone on open, dry and rather flat ground right
 * beside the Camp.
 */
function paintZones(world: World): void {
  const { state } = world;
  const camp = campOf(state);
  const foraging = bestAround(camp, [30, 45, 60], (position) => {
    // More trees than 40 or bushes than 6 make no difference to ten Villagers.
    const trees = Math.min(countAround(state.trees, position, FORAGING_RADIUS) / 40, 1);
    const bushes = Math.min(countAround(state.berryBushes, position, FORAGING_RADIUS) / 6, 1);
    return trees + bushes - metresBetween(camp, position) / 200;
  });
  const housing = bestAround(camp, [HOUSING_RADIUS + 4], (position) => {
    const { highest, lowest } = heightsAround(state, position, HOUSING_RADIUS);
    const isDry = lowest >= state.terrain.waterLevel;
    return (isDry ? 0 : -1000) - countAround(state.trees, position, HOUSING_RADIUS) - 2 * (highest - lowest);
  });
  world.submit({ kind: 'paintZone', ...foraging, radius: FORAGING_RADIUS, zoneType: 'foraging' });
  world.submit({ kind: 'paintZone', ...housing, radius: HOUSING_RADIUS, zoneType: 'housing' });
}

/** A Trail may be interrupted for this many metres and still show the way: its thinnest spots come and go with the traffic. */
const LONGEST_BREAK = 5;

/** Whether a Trail leads from beside one Building to beside another. */
function areLinkedByTrail({ terrain, trails }: WorldState, from: Building, to: Building): boolean {
  const { size } = terrain;
  const isBeside = (cell: number, building: Building) =>
    metresBetween({ x: (cell % size) + 0.5, y: Math.floor(cell / size) + 0.5 }, building) <=
    Math.hypot(building.width, building.depth) / 2 + 3;
  const reached = new Set<number>();
  for (let cell = 0; cell < size * size; cell++) {
    if (trails.wear[cell] >= trails.threshold && isBeside(cell, from)) reached.add(cell);
  }
  // A Set goes on with the cells added while it is being read.
  for (const cell of reached) {
    if (isBeside(cell, to)) return true;
    for (let dy = -LONGEST_BREAK; dy <= LONGEST_BREAK; dy++) {
      for (let dx = -LONGEST_BREAK; dx <= LONGEST_BREAK; dx++) {
        const next = cell + dy * size + dx;
        if (trails.wear[next] >= trails.threshold) reached.add(next);
      }
    }
  }
  return false;
}

describe('a village left alone with one Housing Zone and one Foraging Zone', () => {
  it.each([1, 2, 3, 5, 7, 8, 10, 15, 19, 23])(
    'has houses, workers, stores and Trails after ten Days, and nobody ever starves (seed %i)',
    (seed) => {
      const world = createWorld(seed);
      const { state } = world;
      const camp = campOf(state);
      paintZones(world);

      for (let step = 0; step < 10 * STEPS_PER_DAY; step++) {
        world.advance();
        if (state.villagers.some((villager) => villager.starving)) throw new Error(`somebody starves at step ${step}`);
      }
      expect(state.clock.day).toBe(11);

      expect(state.villagers.length).toBe(10);
      const homes = state.buildings.filter((building) => building.type === 'home' && building.progress === 1);
      for (const villager of state.villagers) expect(homes.map((home) => home.id)).toContain(villager.home);

      for (const type of ['woodcuttersHut', 'gatherersHut'] as const) {
        const huts = state.buildings.filter((building) => building.type === type && building.progress === 1);
        expect(huts.length).toBeGreaterThan(0);
        for (const hut of huts) {
          expect(state.villagers.filter((villager) => villager.job === hut.id).length).toBe(hut.jobPlaces);
          expect(areLinkedByTrail(state, camp, hut)).toBe(true);
        }
      }

      expect(camp.resources.wood).toBeGreaterThan(0);
      expect(camp.resources.berries).toBeGreaterThan(0);
    },
  );
});

describe('a village left alone for thirty Days', () => {
  // Seeds 7 and 10 have their woods and bushes far from the Camp.
  it.each([1, 7, 10])('still feeds everybody, and its Wood has grown (seed %i)', (seed) => {
    const world = createWorld(seed);
    const { state } = world;
    const camp = campOf(state);
    paintZones(world);
    const woodAtDay = new Map<number, number>();
    for (let step = 0; step < 30 * STEPS_PER_DAY; step++) {
      world.advance();
      if (state.villagers.some((villager) => villager.starving)) throw new Error(`somebody starves at step ${step}`);
      woodAtDay.set(state.clock.day, camp.resources.wood);
    }
    expect(camp.resources.berries).toBeGreaterThan(0);
    expect(woodAtDay.get(30)).toBeGreaterThan(woodAtDay.get(10)!);
  });
});

describe('the same seed and the same Interventions at the same steps', () => {
  it('give an identical state after ten Days', () => {
    const run = () => {
      const world = createWorld(3);
      const camp = campOf(world.state);
      for (let step = 0; step < 10 * STEPS_PER_DAY; step++) {
        if (step === 100) paintZones(world);
        // The Player changes its mind on the third Day.
        if (step === 5000) world.submit({ kind: 'eraseZone', x: camp.x + 40, y: camp.y, radius: 25 });
        if (step === 6000) world.submit({ kind: 'paintZone', x: camp.x, y: camp.y + 50, radius: 30, zoneType: 'housing' });
        world.advance();
      }
      return world.state;
    };
    const first = run();
    const second = run();

    expect(first.buildings.length).toBeGreaterThan(5);
    for (const part of ['step', 'clock', 'buildings', 'villagers', 'trees', 'berryBushes'] as const) {
      expect(second[part]).toEqual(first[part]);
    }
    // The fields of the hidden grid have a million cells each, too many for `toEqual`.
    const isSame = (a: ArrayLike<number>, b: ArrayLike<number>) =>
      a.length === b.length && Array.prototype.every.call(a, (value: number, cell: number) => value === b[cell]);
    expect(isSame(second.terrain.heights, first.terrain.heights)).toBe(true);
    expect(isSame(second.walkBlocked, first.walkBlocked)).toBe(true);
    expect(isSame(second.buildBlocked, first.buildBlocked)).toBe(true);
    expect(isSame(second.zones.cells, first.zones.cells)).toBe(true);
    expect(isSame(second.trails.wear, first.trails.wear)).toBe(true);
  });
});
