import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { BuildingType, WorldState } from '../src/simulation';
import { advanceUntil, distanceTo, metresBetween, noNeeds, noNight, paint, smallMap, workersOf } from './helpers';

function finished(state: WorldState, type: BuildingType) {
  return state.buildings.find((building) => building.type === type && building.progress === 1);
}

describe('a Villager whose hands are at work', () => {
  it.each([
    { type: 'woodcuttersHut', resource: 'wood' },
    { type: 'gatherersHut', resource: 'berries' },
  ] as const)('is gathering $resource only beside the plant, for as long as that takes', ({ type, resource }) => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingBerries: 0 },
      shortages: { woodWanted: 100 },
      // The Villagers often have to wait for a route: whoever waits stands still, but does not gather.
      movement: { searchedCellsPerStep: 1 },
      // The one that is watched keeps its Job.
      jobs: { daysInSameWork: 100 },
      buildings: { [type]: { woodCost: 0, workSeconds: 5, gatherSeconds: 5 } },
    });
    const { state } = world;
    paint(world, 'foraging', 60);
    advanceUntil(world, 3000, () => finished(state, type) !== undefined);
    const [worker] = workersOf(state, finished(state, type)!);

    let gathered = 0;
    let stepsAtIt = 0;
    let stepsWaiting = 0;
    for (let step = 0; step < 4000; step++) {
      const { x, y, carrying } = worker;
      const plants = resource === 'wood' ? state.trees : state.berryBushes;
      world.advance();
      const isStill = worker.x === x && worker.y === y;
      if (worker.gathering) {
        expect(worker.gathering).toBe(resource);
        expect(worker.activity).toBe('work');
        expect(worker.carrying).toBeNull();
        expect(isStill).toBe(true);
        expect(plants.some((plant) => metresBetween(plant, worker) < 2.5)).toBe(true);
        stepsAtIt += 1;
      } else if (!carrying && worker.carrying) {
        // 5 s at 0.1 s per step. In the last step the unit is in its hands already.
        expect(stepsAtIt).toBe(49);
        stepsAtIt = 0;
        gathered += 1;
      } else {
        expect(stepsAtIt).toBe(0);
        if (isStill && worker.activity === 'work' && !worker.carrying) stepsWaiting += 1;
      }
    }
    expect(gathered).toBeGreaterThan(3);
    expect(stepsWaiting).toBeGreaterThan(0);
  });

  it('is building only beside a Building Site, exactly when the work there goes on', () => {
    const world = createWorld(1, { map: smallMap, clock: noNight, needs: noNeeds, movement: { searchedCellsPerStep: 1 } });
    const { state } = world;
    paint(world, 'housing', 25, 25, 0);

    let stepsOfWork = 0;
    let stepsWaiting = 0;
    for (let step = 0; step < 5000; step++) {
      const before = state.buildings.map((building) => building.progress);
      const at = state.villagers.map(({ x, y }) => ({ x, y }));
      world.advance();
      const risen = state.buildings.filter((building, index) => building.progress > (before[index] ?? 0));
      const builders = state.villagers.filter((villager) => villager.isBuilding);
      for (const builder of builders) {
        expect(builder.activity).toBe('build');
        expect(risen.some((site) => distanceTo(site, builder) < 4)).toBe(true);
      }
      expect(builders.length > 0).toBe(risen.length > 0);
      stepsOfWork += builders.length;
      stepsWaiting += state.villagers.filter(
        ({ activity, isBuilding, x, y }, index) => activity === 'build' && !isBuilding && x === at[index].x && y === at[index].y,
      ).length;
    }
    // Three Homes of 90 s of work each, at 0.1 s per step.
    expect(stepsOfWork).toBeGreaterThanOrEqual(2700);
    expect(stepsOfWork).toBeLessThan(2720);
    expect(stepsWaiting).toBeGreaterThan(0);
  });
});
