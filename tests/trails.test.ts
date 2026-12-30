import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/simulation';
import type { Villager, World } from '../src/simulation';

/** Which cell of the hidden grid a Villager stands on. */
function cellUnder(villager: Villager, size: number): number {
  return Math.floor(villager.y) * size + Math.floor(villager.x);
}

/** Advance the world, adding up the metres walked on each cell. A step counts for the cell it ends on. */
function walkAndMeasure(world: World, steps: number): Map<number, number> {
  const { terrain, villagers } = world.state;
  const metresOn = new Map<number, number>();
  for (let step = 0; step < steps; step++) {
    const before = villagers.map(({ x, y }) => ({ x, y }));
    world.advance();
    villagers.forEach((villager, index) => {
      const metres = Math.hypot(villager.x - before[index].x, villager.y - before[index].y);
      if (metres === 0) return;
      const cell = cellUnder(villager, terrain.size);
      metresOn.set(cell, (metresOn.get(cell) ?? 0) + metres);
    });
  }
  return metresOn;
}

/** The cells of a hidden-grid field whose value passes the test. */
function cellsWhere(field: ArrayLike<number>, passes: (value: number) => boolean): number[] {
  const cells: number[] = [];
  for (let cell = 0; cell < field.length; cell++) if (passes(field[cell])) cells.push(cell);
  return cells;
}

function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

/** No night and no Needs: Villagers do nothing but stroll near the Camp. */
const nothingToDo = {
  clock: { nightLengthSeconds: 0 },
  needs: { startingLevelMax: 0, hungerPerSecond: 0, tirednessPerSecond: 0 },
};

describe('the ground Villagers walk on', () => {
  it('gets worn with every metre walked, and nowhere else', () => {
    const world = createWorld(1, {
      map: { size: 256 },
      trails: { wearPerMetre: 0.5, wearLostPerSecond: 0, maxWear: 1e6 },
    });
    const { trails } = world.state;
    expect(sum(Array.from(trails.wear))).toBe(0);

    const metresOn = walkAndMeasure(world, 1200);

    const walked = sum(metresOn.values());
    expect(walked).toBeGreaterThan(200);
    // Half a unit of wear per metre. Turning a corner within a step makes the walk look a little shorter than it was.
    const worn = sum(Array.from(trails.wear));
    expect(worn / (walked * 0.5)).toBeGreaterThan(0.99);
    expect(worn / (walked * 0.5)).toBeLessThan(1.05);
    // The cells nobody set foot on have no wear at all.
    const wornButNotWalked = cellsWhere(trails.wear, (wear) => wear > 0).filter((cell) => !metresOn.has(cell));
    expect(wornButNotWalked).toEqual([]);
  });

  /**
   * Everybody walks round the Camp for the first 60 seconds, always over the
   * same narrow ring of ground, and then stands still for good.
   */
  const busyThenQuiet = {
    ...nothingToDo,
    map: { size: 256 },
    villagers: { startingCount: 60, strollRadius: 6, strollMinPauseSeconds: 1e6, strollMaxPauseSeconds: 60 },
  };
  /** Steps of a tenth of a second: time for the last one to set off and arrive. */
  const UNTIL_QUIET = 1000;

  it('recovers at the rate in the settings once nobody walks on it', () => {
    const world = createWorld(1, {
      ...busyThenQuiet,
      trails: { wearPerMetre: 1, wearLostPerSecond: 0.05, threshold: 6, maxWear: 1000 },
    });
    walkAndMeasure(world, UNTIL_QUIET);
    const { wear } = world.state.trails;
    const before = Array.from(wear);
    const wellWorn = cellsWhere(before, (value) => value > 5);
    expect(wellWorn.length).toBeGreaterThan(10);

    // 40 seconds at 0.05 a second: 2 units of wear.
    expect(walkAndMeasure(world, 400).size).toBe(0);

    for (const cell of wellWorn) expect(before[cell] - wear[cell]).toBeCloseTo(2, 3);
  });

  it('becomes a Trail where it is walked again and again, and the Trail fades to nothing when the walking stops', () => {
    const world = createWorld(1, {
      ...busyThenQuiet,
      trails: { wearPerMetre: 1, wearLostPerSecond: 0.02, threshold: 6, maxWear: 12 },
    });
    const { wear, threshold } = world.state.trails;
    expect(threshold).toBe(6);
    const trail = () => cellsWhere(wear, (value) => value >= threshold);
    expect(trail()).toEqual([]);

    const metresOn = walkAndMeasure(world, UNTIL_QUIET);

    // The Trail is the ground that was walked the most: every cell of it was crossed several times.
    expect(trail().length).toBeGreaterThan(20);
    for (const cell of trail()) expect(metresOn.get(cell)).toBeGreaterThan(4);
    const busiest = [...metresOn].filter(([, metres]) => metres > 12).map(([cell]) => cell);
    expect(busiest.length).toBeGreaterThan(0);
    for (const cell of busiest) expect(trail()).toContain(cell);

    // From 12 to 6 at 0.02 a second takes at most 300 seconds, and to 0 at most 600.
    walkAndMeasure(world, 3100);
    expect(trail()).toEqual([]);
    expect(cellsWhere(wear, (value) => value > 0).length).toBeGreaterThan(0);

    walkAndMeasure(world, 3000);
    expect(cellsWhere(wear, (value) => value > 0)).toEqual([]);
  });
});

describe('Villagers walking on a Trail', () => {
  it.each([
    { speedFactor: 1.5, starving: false },
    { speedFactor: 2, starving: false },
    { speedFactor: 1.5, starving: true },
  ])('go $speedFactor times as fast as on other ground (starving: $starving)', ({ speedFactor, starving }) => {
    // Starving Villagers walk at half speed. With no Berries, one second is enough to starve here.
    const needs = starving ? { hungerPerSecond: 1, starvingSpeedFactor: 0.5, tirednessPerSecond: 0 } : nothingToDo.needs;
    const world = createWorld(1, {
      clock: nothingToDo.clock,
      needs,
      camp: { startingBerries: 0 },
      stepSeconds: 0.1,
      map: { size: 256 },
      villagers: { startingCount: 40, walkSpeed: 2, strollRadius: 12, strollMinPauseSeconds: 0, strollMaxPauseSeconds: 2 },
      trails: { speedFactor, threshold: 6 },
    });
    const { terrain, villagers, trails } = world.state;
    for (let step = 0; step < 20; step++) world.advance();
    expect(villagers.every((villager) => villager.starving === starving)).toBe(true);

    const stepsOnTrail: number[] = [];
    const stepsElsewhere: number[] = [];
    for (let step = 0; step < 2000; step++) {
      const before = villagers.map((villager) => ({
        x: villager.x,
        y: villager.y,
        wear: trails.wear[cellUnder(villager, terrain.size)],
      }));
      world.advance();
      villagers.forEach((villager, index) => {
        const { x, y, wear } = before[index];
        const metres = Math.hypot(villager.x - x, villager.y - y);
        if (metres === 0) return;
        if (wear >= 6) stepsOnTrail.push(metres);
        // Ground that is nearly a Trail may become one during the step: leave it out.
        else if (wear < 5) stepsElsewhere.push(metres);
      });
    }

    // 2 m/s for 0.1 s is 0.2 m, or half of that. Steps that turn a corner or arrive are shorter, never longer.
    const metresElsewhere = starving ? 0.1 : 0.2;
    expect(stepsElsewhere.length).toBeGreaterThan(1000);
    expect(Math.max(...stepsElsewhere)).toBeCloseTo(metresElsewhere, 6);
    expect(median(stepsElsewhere)).toBeCloseTo(metresElsewhere, 6);
    expect(stepsOnTrail.length).toBeGreaterThan(1000);
    expect(Math.max(...stepsOnTrail)).toBeCloseTo(metresElsewhere * speedFactor, 6);
    expect(median(stepsOnTrail)).toBeCloseTo(metresElsewhere * speedFactor, 6);
  });
});

describe('Villagers choosing a route', () => {
  interface Walk {
    /** How long the straight route would have been. */
    readonly straightMetres: number;
    readonly metres: number;
    readonly metresOnTrail: number;
  }

  /**
   * Watch Villagers walk over open ground where slopes cost nothing, so that
   * only a Trail can be a reason not to go straight. Walks that a Building or
   * water could be in the way of are left out.
   */
  function watchWalks(speedFactor: number): Walk[] {
    const world = createWorld(1, {
      ...nothingToDo,
      map: { size: 256 },
      villagers: { startingCount: 40, walkSpeed: 4, strollRadius: 40, strollMinPauseSeconds: 0, strollMaxPauseSeconds: 1 },
      movement: { slopeCost: 0 },
      trails: { speedFactor, threshold: 6, maxWear: 12, wearLostPerSecond: 0.04 },
    });
    const { terrain, villagers, trails, walkBlocked } = world.state;
    const { size } = terrain;
    const walks: Walk[] = [];
    const current = villagers.map(({ x, y }) => ({ fromX: x, fromY: y, metres: 0, metresOnTrail: 0 }));
    for (let step = 0; step < 6000; step++) {
      const before = villagers.map(({ x, y }) => ({ x, y }));
      world.advance();
      villagers.forEach((villager, index) => {
        const walk = current[index];
        const metres = Math.hypot(villager.x - before[index].x, villager.y - before[index].y);
        if (metres > 0) {
          walk.metres += metres;
          if (trails.wear[cellUnder(villager, size)] >= trails.threshold) walk.metresOnTrail += metres;
          return;
        }
        // Standing still: if it was walking until now, it has just arrived.
        if (walk.metres > 0 && isOpenBetween(walkBlocked, size, walk.fromX, walk.fromY, villager.x, villager.y)) {
          const straightMetres = straightRoute(walk.fromX, walk.fromY, villager.x, villager.y);
          walks.push({ straightMetres, metres: walk.metres, metresOnTrail: walk.metresOnTrail });
        }
        current[index] = { fromX: villager.x, fromY: villager.y, metres: 0, metresOnTrail: 0 };
      });
    }
    return walks;
  }

  /** The length of a route in the eight directions of the hidden grid, with nothing in the way. */
  function straightRoute(fromX: number, fromY: number, toX: number, toY: number): number {
    const dx = Math.abs(toX - fromX);
    const dy = Math.abs(toY - fromY);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  }

  /** Whether the whole rectangle between two positions can be walked on. */
  function isOpenBetween(
    walkBlocked: ArrayLike<number>,
    size: number,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): boolean {
    for (let cy = Math.floor(Math.min(fromY, toY)); cy <= Math.floor(Math.max(fromY, toY)); cy++) {
      for (let cx = Math.floor(Math.min(fromX, toX)); cx <= Math.floor(Math.max(fromX, toX)); cx++) {
        if (walkBlocked[cy * size + cx]) return false;
      }
    }
    return true;
  }

  /** Walks clearly longer than they had to be. Starting and arriving off a cell's centre can add 2 m to any walk. */
  const detours = (walks: Walk[]) => walks.filter((walk) => walk.metres > walk.straightMetres + 2);

  it('take a Trail that is a little longer than the straight route', () => {
    const walks = watchWalks(1.5);
    const longer = detours(walks);

    expect(walks.length).toBeGreaterThan(500);
    expect(longer.length).toBeGreaterThan(50);
    // It is the Trail they go out of their way for: they walk most of the way on it.
    const onTrail = sum(longer.map((walk) => walk.metresOnTrail)) / sum(longer.map((walk) => walk.metres));
    expect(onTrail).toBeGreaterThan(0.7);
    // Only a little longer: more than half as long again would be slower than the straight route.
    for (const walk of longer) expect(walk.metres).toBeLessThan(walk.straightMetres * 1.5 + 2);
  });

  it('go straight when a Trail makes them no faster', () => {
    const walks = watchWalks(1);

    expect(walks.length).toBeGreaterThan(500);
    expect(detours(walks)).toEqual([]);
  });
});

describe('Trails', () => {
  it.each([1, 13, 18])('never form on water or under the Camp, however close Villagers walk (seed %i)', (seed) => {
    const world = createWorld(seed, {
      villagers: { startingCount: 60, walkSpeed: 5, strollRadius: 60, strollMinPauseSeconds: 0, strollMaxPauseSeconds: 1 },
      trails: { wearLostPerSecond: 0 },
    });
    const { terrain, trails, buildings, walkBlocked } = world.state;
    for (let step = 0; step < 3000; step++) world.advance();

    const worn = cellsWhere(trails.wear, (wear) => wear > 0);
    expect(worn.filter((cell) => terrain.heights[cell] < terrain.waterLevel)).toEqual([]);
    const camp = buildings[0];
    const underCamp = worn.filter((cell) => {
      const dx = (cell % terrain.size) + 0.5 - camp.x;
      const dy = Math.floor(cell / terrain.size) + 0.5 - camp.y;
      const along = dx * Math.cos(camp.rotation) + dy * Math.sin(camp.rotation);
      const across = -dx * Math.sin(camp.rotation) + dy * Math.cos(camp.rotation);
      return Math.abs(along) <= camp.width / 2 && Math.abs(across) <= camp.depth / 2;
    });
    expect(underCamp).toEqual([]);

    // Trails did form, right up to the ground that cannot be walked on.
    const trail = cellsWhere(trails.wear, (wear) => wear >= trails.threshold);
    expect(trail.length).toBeGreaterThan(500);
    expect(trail.some((cell) => walkBlocked[cell + 1] || walkBlocked[cell + terrain.size])).toBe(true);
  });

  it('are the same for the same seed, step after step', () => {
    const settings = { map: { size: 256 }, villagers: { startingCount: 40 } };
    const first = createWorld(3, settings);
    const second = createWorld(3, settings);
    for (let step = 0; step < 1500; step++) {
      first.advance();
      second.advance();
    }

    expect(cellsWhere(first.state.trails.wear, (wear) => wear > 0).length).toBeGreaterThan(100);
    expect(Array.from(second.state.trails.wear)).toEqual(Array.from(first.state.trails.wear));
    expect(second.state.villagers).toEqual(first.state.villagers);
  });
});

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
