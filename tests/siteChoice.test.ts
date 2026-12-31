import { describe, expect, it } from 'vitest';
import { createWorld, zoneTypeAt } from '../src/simulation';
import type { Building, World, WorldState } from '../src/simulation';
import { advance, advanceUntil, distanceTo, isInsideFootprint, isWater, noNeeds, noNight, paint, pointsOf, smallMap } from './helpers';

/**
 * Villagers weigh several qualities of a spot against each other, so no single Building has to show any of them. Each
 * test compares the Homes of the same seeds with the default preferences and with one of them switched off.
 */
const seeds = [1, 2, 3, 5, 8, 11, 13, 18];

type Preference = 'level' | 'nearCamp' | 'nearTrails' | 'apart';

/** What a measure of the first Home adds up to over all the seeds, with a preference as it is by default, or switched off. */
function total(measure: (world: World) => number, switchedOff?: Preference): number {
  const site = switchedOff ? { [switchedOff]: 0 } : {};
  return seeds
    .map((seed) => measure(createWorld(seed, { map: smallMap, clock: noNight, needs: noNeeds, buildings: { home: { site } } })))
    .reduce((sum, value) => sum + value, 0);
}

/** Paint a Housing Zone of this radius around the Camp and wait for the first Home to be started. */
function startHome(world: World, radius: number): Building {
  const { state } = world;
  const [camp] = state.buildings;
  world.submit({ kind: 'paintZone', x: camp.x, y: camp.y, radius, zoneType: 'housing' });
  for (let step = 0; step < 100 && state.buildings.length === 1; step++) world.advance();
  expect(state.buildings[1].type).toBe('home');
  return state.buildings[1];
}

/** The hidden-grid cells with their centre inside a Building's footprint, or at most `margin` metres outside it. */
function cellsOf({ terrain }: WorldState, building: Building, margin = 0): number[] {
  const reach = Math.ceil(Math.hypot(building.width, building.depth) / 2 + margin);
  const cells: number[] = [];
  for (let cy = Math.floor(building.y) - reach; cy <= building.y + reach; cy++) {
    for (let cx = Math.floor(building.x) - reach; cx <= building.x + reach; cx++) {
      if (cx < 0 || cy < 0 || cx >= terrain.size || cy >= terrain.size) continue;
      const dx = cx + 0.5 - building.x;
      const dy = cy + 0.5 - building.y;
      const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
      const across = dy * Math.cos(building.rotation) - dx * Math.sin(building.rotation);
      const outAlong = Math.max(Math.abs(along) - building.width / 2, 0);
      const outAcross = Math.max(Math.abs(across) - building.depth / 2, 0);
      if (Math.hypot(outAlong, outAcross) <= margin) cells.push(cy * terrain.size + cx);
    }
  }
  return cells;
}

describe('the spot Villagers choose for a Building', () => {
  it('is rather on flat ground', () => {
    /** Metres between the highest and the lowest ground under the Home. */
    const heightDifference = (world: World) => {
      const heights = cellsOf(world.state, startHome(world, 70)).map((cell) => world.state.terrain.heights[cell]);
      return Math.max(...heights) - Math.min(...heights);
    };
    expect(total(heightDifference)).toBeLessThan(0.7 * total(heightDifference, 'level'));
  });

  it('is rather close to the Camp', () => {
    const metresToCamp = (world: World) => {
      const home = startHome(world, 70);
      const [camp] = world.state.buildings;
      return Math.hypot(home.x - camp.x, home.y - camp.y);
    };
    expect(total(metresToCamp)).toBeLessThan(0.7 * total(metresToCamp, 'nearCamp'));
  });

  it('is rather beside a Trail, but not on top of one', () => {
    /** 1 when the Home has a Trail at most 4 m away and none under it. The strolls around the Camp have drawn some by then. */
    const isBesideTrail = (world: World) => {
      const { state } = world;
      for (let step = 0; step < 4000; step++) world.advance();
      // As it is now: the ground under a new Building Site loses its wear.
      const isTrail = Array.from(state.trails.wear, (wear) => wear >= state.trails.threshold);
      const home = startHome(world, 70);
      const hasTrail = (margin: number) => cellsOf(state, home, margin).some((cell) => isTrail[cell]);
      return hasTrail(4) && !hasTrail(0) ? 1 : 0;
    };
    const homesBesideTrails = total(isBesideTrail);
    expect(homesBesideTrails).toBeGreaterThanOrEqual(seeds.length - 1);
    expect(total(isBesideTrail, 'nearTrails')).toBeLessThanOrEqual(homesBesideTrails / 2);
  });

  it('is rather at some distance from the other Buildings', () => {
    /** Metres of open ground between two Buildings. More than 6 make no difference. */
    const gap = (home: Building, other: Building) => Math.min(...pointsOf(home).map((point) => distanceTo(other, point)), 6);
    /** The least of them between the third Home and the two before it. */
    const gapToHomes = (world: World) => {
      const { state } = world;
      // On one side of the Camp, so that they all want the same corner of the Zone.
      paint(world, 'housing', 20, 0, -15);
      advanceUntil(world, 100, () => state.buildings.length === 4);
      const [, first, second, third] = state.buildings;
      return Math.min(gap(third, first), gap(third, second));
    };
    const gapToCamp = (world: World) => gap(startHome(world, 40), world.state.buildings[0]);
    expect(total(gapToHomes)).toBeGreaterThan(1.2 * total(gapToHomes, 'apart'));
    expect(total(gapToCamp)).toBeGreaterThan(1.2 * total(gapToCamp, 'apart'));
  });
});

describe('the spot of a hut', () => {
  // Many huts with one Job place each, close together because they all want to be near the Camp.
  const manyHuts = { woodCost: 0, workSeconds: 1, jobPlaces: 1, plantsNeeded: 0, site: { nearCamp: 1, level: 0 } } as const;

  it.each([1, 2, 3, 5, 13, 18])(
    'is wholly inside the Foraging Zone, on dry land, clear of every other Building (seed %i)',
    (seed) => {
      const world = createWorld(seed, {
        // More water than usual, so that the Zone has shores.
        map: { ...smallMap, meanHeight: 1.5, hillHeight: 14, hillWidth: 110 },
        clock: noNight,
        needs: noNeeds,
        camp: { startingBerries: 0 },
        villagers: { startingCount: 40, walkSpeed: 10 },
        shortages: { woodWanted: 10_000, berriesWantedPerVillager: 10_000 },
        buildings: { woodcuttersHut: manyHuts, gatherersHut: manyHuts },
        construction: { secondsBetweenStarts: 0.1, daysBetweenHuts: 0 },
      });
      const { state } = world;
      // Several strokes that overlap, so the Zone has an outline of its own.
      paint(world, 'foraging', 40, 25, 0);
      paint(world, 'foraging', 30, -30, 30);
      paint(world, 'foraging', 15, 0, -45);
      advance(world, 3000);

      for (const type of ['woodcuttersHut', 'gatherersHut'] as const) {
        const huts = state.buildings.filter((building) => building.type === type);
        expect(huts.length).toBeGreaterThan(4);
        for (const hut of huts) {
          for (const { x, y } of pointsOf(hut)) {
            expect(zoneTypeAt(state, x, y)).toBe('foraging');
            expect(isWater(state.terrain, Math.floor(x), Math.floor(y))).toBe(false);
            for (const other of state.buildings) if (other !== hut) expect(isInsideFootprint(other, x, y)).toBe(false);
          }
        }
      }
    },
  );
});
