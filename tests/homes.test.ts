import { describe, expect, it } from 'vitest';
import { createWorld, zoneTypeAt } from '../src/simulation';
import type { Building, World, WorldState } from '../src/simulation';

/** A small map, and Days of 60 s with the last 20 s night: 600 steps of 0.1 s each. */
const smallMap = { size: 256 } as const;
const shortDays = { dayLengthSeconds: 60, nightLengthSeconds: 20 } as const;
const noNight = { dayLengthSeconds: 240, nightLengthSeconds: 0 } as const;
const noNeeds = { startingLevelMax: 0, hungerPerSecond: 0, tirednessPerSecond: 0 } as const;

function campOf(state: WorldState): Building {
  const camp = state.buildings.find((building) => building.type === 'camp');
  if (!camp) throw new Error('this world has no Camp');
  return camp;
}

/** Every Home, finished or not. */
function homesOf(state: WorldState): Building[] {
  return state.buildings.filter((building) => building.type === 'home');
}

function finishedHomesOf(state: WorldState): Building[] {
  return homesOf(state).filter((home) => home.progress === 1);
}

function advance(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) world.advance();
}

/** Paint a Housing Zone centred `east` and `south` metres from the Camp. */
function paintHousing(world: World, radius: number, east = 0, south = 0): void {
  const camp = campOf(world.state);
  world.submit({ kind: 'paintZone', x: camp.x + east, y: camp.y + south, radius, zoneType: 'housing' });
}

/** Paint a Foraging Zone centred on the Camp. */
function paintForaging(world: World, radius: number): void {
  const camp = campOf(world.state);
  world.submit({ kind: 'paintZone', x: camp.x, y: camp.y, radius, zoneType: 'foraging' });
}

/** Points of a Building's footprint, `spacing` metres apart at most, its edges and corners included. */
function pointsOf(building: Building, spacing = 0.25): { x: number; y: number }[] {
  const { x, y, width, depth, rotation } = building;
  const columns = Math.ceil(width / spacing);
  const rows = Math.ceil(depth / spacing);
  const points = [];
  for (let column = 0; column <= columns; column++) {
    for (let row = 0; row <= rows; row++) {
      const along = (column / columns - 0.5) * width;
      const across = (row / rows - 0.5) * depth;
      points.push({
        x: x + along * Math.cos(rotation) - across * Math.sin(rotation),
        y: y + along * Math.sin(rotation) + across * Math.cos(rotation),
      });
    }
  }
  return points;
}

/** Whether a free position is inside the rectangle a Building stands on. */
function isInsideFootprint(building: Building, x: number, y: number): boolean {
  const dx = x - building.x;
  const dy = y - building.y;
  const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
  const across = -dx * Math.sin(building.rotation) + dy * Math.cos(building.rotation);
  return Math.abs(along) <= building.width / 2 && Math.abs(across) <= building.depth / 2;
}

describe('where Homes are started', () => {
  it('is nowhere when there is no Housing Zone: no Home and no Building Site ever appear', () => {
    const world = createWorld(1, { map: smallMap, clock: shortDays });
    // A Foraging Zone is no permission to build a Home.
    const camp = campOf(world.state);
    world.submit({ kind: 'paintZone', x: camp.x + 30, y: camp.y, radius: 20, zoneType: 'foraging' });

    for (let step = 0; step < 600 * 4; step++) {
      world.advance();
      if (homesOf(world.state).length > 0) throw new Error(`a Home was started at step ${step}`);
    }
  });

  it.each([1, 2, 3, 5, 13, 18])(
    'is inside the Housing Zone, on dry land, clear of every other Building (seed %i)',
    (seed) => {
      const world = createWorld(seed, { map: smallMap, clock: noNight, villagers: { startingCount: 60 } });
      const { state } = world;
      const { terrain } = state;
      // Several strokes that overlap, so the Zone has an outline of its own.
      paintHousing(world, 25, 20, 0);
      paintHousing(world, 18, -20, 25);
      paintHousing(world, 12, 0, -35);

      advance(world, 1200);

      const homes = homesOf(state);
      expect(homes.length).toBeGreaterThan(4);
      for (const home of homes) {
        for (const { x, y } of pointsOf(home)) {
          expect(zoneTypeAt(state, x, y)).toBe('housing');
          expect(terrain.heights[Math.floor(y) * terrain.size + Math.floor(x)]).toBeGreaterThanOrEqual(terrain.waterLevel);
          for (const other of state.buildings) {
            if (other !== home) expect(isInsideFootprint(other, x, y)).toBe(false);
          }
        }
        // Nor does it stand on a tree or a berry bush.
        for (const plant of [...state.trees, ...state.berryBushes]) {
          expect(isInsideFootprint(home, plant.x, plant.y)).toBe(false);
        }
      }
      // Free positions and rotations: nothing lines up with the hidden grid or with another Home.
      expect(new Set(homes.map((home) => home.rotation)).size).toBe(homes.length);
      expect(homes.every((home) => home.x % 1 !== 0 && home.y % 1 !== 0)).toBe(true);
    },
  );
});

/** How far a Villager is from the edge of a Building's footprint, in metres. 0 when inside. */
function distanceTo(building: Building, { x, y }: { x: number; y: number }): number {
  const dx = x - building.x;
  const dy = y - building.y;
  const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
  const across = -dx * Math.sin(building.rotation) + dy * Math.cos(building.rotation);
  return Math.hypot(
    Math.max(Math.abs(along) - building.width / 2, 0),
    Math.max(Math.abs(across) - building.depth / 2, 0),
  );
}

describe('a Housing Zone across the water', () => {
  it('gets no Building Site: nobody can walk there', () => {
    const world = createWorld(7, { map: smallMap, clock: noNight });
    const { state } = world;
    const { size } = state.terrain;
    const camp = campOf(state);
    // Zone the whole map, then erase the land that can be walked to from the Camp.
    world.submit({ kind: 'paintZone', x: size / 2, y: size / 2, radius: size, zoneType: 'housing' });
    const start = Math.floor(state.villagers[0].y) * size + Math.floor(state.villagers[0].x);
    const reached = new Set([start]);
    const frontier = [start];
    while (frontier.length > 0) {
      const cell = frontier.pop()!;
      const cx = cell % size;
      const cy = Math.floor(cell / size);
      world.submit({ kind: 'eraseZone', x: cx + 0.5, y: cy + 0.5, radius: 0.1 });
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
        const next = ny * size + nx;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || state.walkBlocked[next] || reached.has(next)) continue;
        reached.add(next);
        frontier.push(next);
      }
    }
    world.submit({ kind: 'eraseZone', x: camp.x, y: camp.y, radius: 8 });
    expect(Array.from(state.zones.cells).filter((code) => code !== 0).length).toBeGreaterThan(2000);

    advance(world, 1000);

    expect(homesOf(state)).toEqual([]);
  });
});

describe('a Building Site', () => {
  it('waits for the Wood it costs, which Villagers carry from the Camp by hand, one unit at a time', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      villagers: { startingCount: 4 },
      buildings: { home: { woodCost: 10, workSeconds: 1e6 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paintHousing(world, 12, 35, 0);

    let mostCarriers = 0;
    for (let step = 0; step < 3000; step++) {
      const before = {
        camp: camp.resources.wood,
        site: homesOf(state)[0]?.resources.wood ?? 0,
        carrying: state.villagers.map((villager) => villager.carrying),
      };
      world.advance();
      const [site] = homesOf(state);
      if (!site) continue;

      // Wherever the Wood is, none is lost and none is made: it is at the Camp, in someone's hands, or at the site.
      const carriers = state.villagers.filter((villager) => villager.carrying === 'wood');
      expect(camp.resources.wood + carriers.length + site.resources.wood).toBe(40);
      mostCarriers = Math.max(mostCarriers, carriers.length);
      // It changes hands only where the Villager stands: right beside the Camp, or right beside the site.
      state.villagers.forEach((villager, index) => {
        if (before.carrying[index] === villager.carrying) return;
        expect(distanceTo(villager.carrying ? camp : site, villager)).toBeLessThan(4);
      });
      expect(camp.resources.wood).toBeLessThanOrEqual(before.camp);
      expect(site.resources.wood).toBeGreaterThanOrEqual(before.site);
      if (site.resources.wood < 10) expect(site.progress).toBe(0);
    }

    // Exactly what it costs went there, no more, and several Villagers helped.
    expect(homesOf(state).length).toBe(1);
    expect(homesOf(state)[0].woodCost).toBe(10);
    expect(homesOf(state)[0].resources.wood).toBe(10);
    expect(camp.resources.wood).toBe(30);
    expect(mostCarriers).toBeGreaterThan(1);
  });

  it('is built over time once all its Wood is there, and becomes a Home that has used the Wood up', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      villagers: { startingCount: 1 },
      buildings: { home: { woodCost: 2, workSeconds: 20 } },
    });
    const { state } = world;
    const [villager] = state.villagers;
    paintHousing(world, 12, 25, 0);

    let stepsOfWork = 0;
    let progressBefore = 0;
    for (let step = 0; step < 3000 && finishedHomesOf(state).length === 0; step++) {
      world.advance();
      const [site] = homesOf(state);
      if (!site || site.progress === progressBefore) continue;
      // The work goes up a little at every step, and only with a Villager there to do it.
      expect(site.progress).toBeGreaterThan(progressBefore);
      expect(site.progress - progressBefore).toBeLessThan(0.01);
      expect(villager.activity).toBe('build');
      expect(distanceTo(site, villager)).toBeLessThan(4);
      if (site.progress < 1) expect(site.resources.wood).toBe(2);
      stepsOfWork += 1;
      progressBefore = site.progress;
    }

    const [home] = homesOf(state);
    expect(home.progress).toBe(1);
    // 20 s of work for one Villager.
    expect(stepsOfWork).toBeGreaterThanOrEqual(199);
    expect(stepsOfWork).toBeLessThanOrEqual(201);
    expect(home.resources).toEqual({ wood: 0, berries: 0 });
    expect(campOf(state).resources.wood).toBe(38);
  });

  it('is built more slowly by a starving Villager', () => {
    const stepsOfWork = (hungerPerSecond: number) => {
      const world = createWorld(1, {
        map: smallMap,
        clock: noNight,
        camp: { startingBerries: 0 },
        needs: { startingLevelMax: 0, hungerPerSecond, tirednessPerSecond: 0, starvingSpeedFactor: 0.5 },
        villagers: { startingCount: 1 },
        buildings: { home: { woodCost: 0, workSeconds: 10 } },
      });
      paintHousing(world, 12, 25, 0);
      let steps = 0;
      for (let step = 0; step < 3000 && finishedHomesOf(world.state).length === 0; step++) {
        const before = homesOf(world.state)[0]?.progress ?? 0;
        world.advance();
        if ((homesOf(world.state)[0]?.progress ?? 0) > before) steps += 1;
      }
      return steps;
    };

    expect(stepsOfWork(0) / 100).toBeCloseTo(1, 1);
    expect(stepsOfWork(1) / 200).toBeCloseTo(1, 1);
  });

  it('waits when the Camp runs out of Wood, and goes on when there is Wood again', () => {
    const world = createWorld(5, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 4 },
      villagers: { startingCount: 4 },
      buildings: { home: { woodCost: 6, workSeconds: 10 }, woodcuttersHut: { woodCost: 0, workSeconds: 5, workerShare: 0.5 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paintHousing(world, 12, 25, 0);

    advance(world, 6000);
    const [site] = homesOf(state);
    expect(camp.resources.wood).toBe(0);
    expect(site.resources.wood).toBe(4);
    expect(site.progress).toBe(0);
    expect(state.villagers.every((villager) => villager.activity === 'idle' && !villager.carrying)).toBe(true);

    // Woodcutters bring new Wood once there is a Zone for them. Their Zone leaves the one of the Home alone.
    paintForaging(world, 60);
    paintHousing(world, 12, 25, 0);
    let mostWood = 0;
    for (let step = 0; step < 12_000 && site.progress < 1; step++) {
      world.advance();
      expect(site.resources.wood).toBeGreaterThanOrEqual(site.progress < 1 ? mostWood : 0);
      mostWood = Math.max(mostWood, site.resources.wood);
    }

    expect(mostWood).toBe(6);
    expect(site.progress).toBe(1);
    expect(homesOf(state)).toEqual([site]);
  });
});

describe('a People without Homes', () => {
  it.each([1, 2, 3])('has at least one Home standing two Days after a Housing Zone is painted (seed %i)', (seed) => {
    const world = createWorld(seed);
    paintHousing(world, 30, 25, 0);

    // Two Days of 240 s, at 0.1 s per step.
    advance(world, 4800);

    expect(world.state.clock.day).toBe(3);
    expect(finishedHomesOf(world.state).length).toBeGreaterThanOrEqual(1);
  });
});

/** How many Villagers live in each Home that has any, by Home id. */
function residentsByHome(state: WorldState): Map<number, number> {
  const residents = new Map<number, number>();
  for (const { home } of state.villagers) if (home !== null) residents.set(home, (residents.get(home) ?? 0) + 1);
  return residents;
}

describe('a finished Home', () => {
  it('takes in Villagers without one, up to its room, until everybody has a Home', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 10 },
      buildings: { home: { room: 3, woodCost: 2, workSeconds: 10 } },
    });
    const { state } = world;
    paintHousing(world, 25, 25, 0);
    const homeOf = state.villagers.map((villager) => villager.home);
    expect(homeOf).toEqual(Array(10).fill(null));

    for (let step = 0; step < 6000; step++) {
      world.advance();
      state.villagers.forEach(({ home }, index) => {
        if (home === homeOf[index]) return;
        // A Villager moves in once, into a Home that is finished, and stays.
        expect(homeOf[index]).toBeNull();
        expect(finishedHomesOf(state).map(({ id }) => id)).toContain(home);
        homeOf[index] = home;
      });
      for (const residents of residentsByHome(state).values()) expect(residents).toBeLessThanOrEqual(3);
      // With a Home finished, nobody stays without one while there is room.
      const homeless = state.villagers.filter((villager) => villager.home === null).length;
      const places = finishedHomesOf(state).length * 3;
      expect(homeless).toBe(Math.max(10 - places, 0));
    }

    // 10 Villagers, 3 to a Home: four Homes, the last with room to spare.
    expect(homesOf(state).length).toBe(4);
    expect(homesOf(state).every((home) => home.room === 3 && home.progress === 1)).toBe(true);
    expect([...residentsByHome(state).values()].sort()).toEqual([1, 3, 3, 3]);
  });
});

describe('a new Home', () => {
  it('is started only when those under construction have no room for all the Villagers without one', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 9 },
      camp: { startingWood: 14 },
      buildings: { home: { room: 4, woodCost: 5, workSeconds: 30 } },
    });
    const { state } = world;
    paintHousing(world, 40, 25, 0);

    let homesBefore = 0;
    for (let step = 0; step < 6000; step++) {
      const homeless = state.villagers.filter((villager) => villager.home === null).length;
      const roomComing = homesOf(state).filter((home) => home.progress < 1).length * 4;
      world.advance();
      const homes = homesOf(state).length;
      if (homes > homesBefore) {
        expect(homes).toBe(homesBefore + 1);
        expect(roomComing).toBeLessThan(homeless);
      }
      homesBefore = homes;
    }

    // Three Homes are enough for 9, and no fourth is started, even if the Wood for the third runs out.
    expect(homesBefore).toBe(3);
    expect(finishedHomesOf(state).length).toBe(2);
  });
});

describe('Villagers with a Home', () => {
  it('go there at night, and those without one to the Camp', () => {
    // Room for 4 of the 10, and Wood for one Home only.
    const world = createWorld(1, {
      map: smallMap,
      clock: { dayLengthSeconds: 200, nightLengthSeconds: 80 },
      camp: { startingWood: 4 },
      villagers: { startingCount: 10, walkSpeed: 3 },
      buildings: { home: { woodCost: 4, workSeconds: 10 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paintHousing(world, 10, 40, 0);

    // The end of the second night.
    advance(world, 3999);
    expect(state.clock.isNight).toBe(true);
    const [home] = finishedHomesOf(state);
    expect(state.villagers.filter((villager) => villager.home === home.id).length).toBe(4);
    for (const villager of state.villagers) {
      expect(villager.activity).toBe('rest');
      expect(distanceTo(villager.home === null ? camp : home, villager)).toBeLessThan(4);
    }

    // In the morning they are up again.
    advance(world, 1);
    expect(state.clock.isNight).toBe(false);
    expect(state.villagers.every((villager) => villager.activity !== 'rest')).toBe(true);
  });

  it('rest there when they are tired, and recover faster than those who rest at the Camp', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      camp: { startingWood: 2 },
      villagers: { startingCount: 8 },
      needs: {
        startingLevelMax: 0,
        hungerPerSecond: 0,
        tirednessPerSecond: 0.004,
        tiredAt: 0.9,
        restAtCampPerSecond: 0.01,
        restAtHomePerSecond: 0.03,
      },
      buildings: { home: { woodCost: 2, workSeconds: 5 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paintHousing(world, 10, 40, 0);

    const recovered = { atHome: 0, atCamp: 0 };
    for (let step = 0; step < 4000; step++) {
      const before = state.villagers.map((villager) => villager.tiredness);
      world.advance();
      state.villagers.forEach((villager, index) => {
        const relief = before[index] - villager.tiredness;
        if (relief <= 0) return;
        const home = state.buildings.find((building) => building.id === villager.home);
        expect(villager.activity).toBe('rest');
        expect(distanceTo(home ?? camp, villager)).toBeLessThan(4);
        // Per step of 0.1 s.
        expect(relief).toBeCloseTo(home ? 0.003 : 0.001, 6);
        recovered[home ? 'atHome' : 'atCamp'] += 1;
      });
    }
    expect(recovered.atHome).toBeGreaterThan(100);
    expect(recovered.atCamp).toBeGreaterThan(100);
  });
});

describe('a Building Site that appears among Villagers', () => {
  it.each([1, 2, 3])('lets those who stand on it walk out, and nobody ever walks into it (seed %i)', (seed) => {
    // A crowd around the Camp, where the Homes rise. Half the time they stand still, half the time they stroll.
    const world = createWorld(seed, {
      map: smallMap,
      clock: noNight,
      needs: noNeeds,
      camp: { startingWood: 60 },
      villagers: { startingCount: 80, strollRadius: 25, strollMinPauseSeconds: 5, strollMaxPauseSeconds: 60 },
      buildings: { home: { woodCost: 3, workSeconds: 20 } },
    });
    const { state } = world;
    paintHousing(world, 25);

    let caught = 0;
    const stepsInside = state.villagers.map(() => 0);
    let homesBefore: Building[] = [];
    for (let step = 0; step < 3000; step++) {
      world.advance();
      const homes = [...homesOf(state)];
      state.villagers.forEach((villager, index) => {
        const inside = homes.find((home) => isInsideFootprint(home, villager.x, villager.y));
        if (!inside) {
          stepsInside[index] = 0;
          return;
        }
        if (stepsInside[index] === 0) {
          // Caught by a Building Site that has just appeared, never by walking into one that was there.
          if (homesBefore.includes(inside)) throw new Error(`step ${step}: Villager ${index} walked into a Building`);
          caught += 1;
        }
        stepsInside[index] += 1;
        // No footprint is deeper than 3 m from its edge: a few seconds of walking.
        if (stepsInside[index] > 40) throw new Error(`step ${step}: Villager ${index} is stuck in a Building`);
      });
      homesBefore = homes;
    }

    expect(caught).toBeGreaterThan(0);
    expect(finishedHomesOf(state).length).toBeGreaterThan(10);
  });

  it('leaves no Trail wear under it, not even when it rises on a Trail', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 80, strollRadius: 25, strollMinPauseSeconds: 0, strollMaxPauseSeconds: 2 },
      trails: { wearLostPerSecond: 0 },
    });
    const { state } = world;
    const { size } = state.terrain;
    advance(world, 3000);
    const wearBefore = Array.from(state.trails.wear);
    paintHousing(world, 25);

    advance(world, 3000);

    let rosenOnTrail = 0;
    for (const home of homesOf(state)) {
      const cells = new Set(pointsOf(home).map(({ x, y }) => Math.floor(y) * size + Math.floor(x)));
      for (const cell of cells) {
        expect(state.trails.wear[cell]).toBe(0);
        if (wearBefore[cell] >= state.trails.threshold) rosenOnTrail += 1;
      }
    }
    expect(homesOf(state).length).toBeGreaterThan(5);
    expect(rosenOnTrail).toBeGreaterThan(0);
  });
});

describe('erasing a Housing Zone', () => {
  it('leaves a finished Home standing, with its Villagers, and stops new construction there', () => {
    const world = createWorld(1, {
      map: smallMap,
      clock: noNight,
      villagers: { startingCount: 12 },
      buildings: { home: { woodCost: 2, workSeconds: 10 } },
    });
    const { state } = world;
    const camp = campOf(state);
    // Just room for one Home.
    paintHousing(world, 7, 0, -25);
    for (let step = 0; step < 3000 && finishedHomesOf(state).length === 0; step++) world.advance();
    advance(world, 1000);
    const [home] = homesOf(state);
    expect(homesOf(state).length).toBe(1);
    const residents = residentsByHome(state).get(home.id);
    expect(residents).toBe(4);

    // Two more Zones, and one of them is erased again before anything rises there, together with the first.
    paintHousing(world, 14, -30, 0);
    paintHousing(world, 10, 25, 0);
    world.submit({ kind: 'eraseZone', x: camp.x + 25, y: camp.y, radius: 11 });
    world.submit({ kind: 'eraseZone', x: camp.x, y: camp.y - 25, radius: 8 });
    advance(world, 3000);

    expect(homesOf(state)[0]).toBe(home);
    expect(home.progress).toBe(1);
    expect(residentsByHome(state).get(home.id)).toBe(4);
    const others = homesOf(state).slice(1);
    expect(others.length).toBe(2);
    for (const other of others) expect(Math.hypot(other.x - (camp.x - 30), other.y - camp.y)).toBeLessThan(14);
  });
});

describe('Villagers with Homes to build', () => {
  it('still eat when hungry, rest when tired and sleep at night, and no Wood gets lost on the way', () => {
    // Slow carriers and quick Needs, so that both hunger and the night catch them with Wood in their hands.
    const needs = { hungryAt: 0.5, tiredAt: 0.7, hungerPerSecond: 0.01, hungerPerBerry: 0.5, tirednessPerSecond: 0.008 };
    const world = createWorld(1, {
      map: smallMap,
      clock: { dayLengthSeconds: 120, nightLengthSeconds: 40 },
      // Just the Wood that three Homes take: not one unit may be forgotten anywhere.
      camp: { startingWood: 24, startingBerries: 400 },
      needs: { ...needs, restAtCampPerSecond: 0.03, restAtHomePerSecond: 0.05 },
      buildings: { home: { woodCost: 8, workSeconds: 60 } },
    });
    const { state } = world;
    const camp = campOf(state);
    paintHousing(world, 14, -30, 0);

    const carriedWhile = { eat: 0, rest: 0 };
    for (let step = 0; step < 1200 * 6; step++) {
      const before = state.villagers.map(({ hunger, tiredness }) => ({ hunger, tiredness }));
      world.advance();
      let wood = camp.resources.wood;
      state.villagers.forEach((villager, index) => {
        if (villager.carrying) wood += 1;
        const works = villager.activity === 'haul' || villager.activity === 'build';
        if (works) {
          expect(state.clock.isNight).toBe(false);
          expect(before[index].hunger).toBeLessThan(needs.hungryAt);
          expect(before[index].tiredness).toBeLessThan(needs.tiredAt);
        } else if (villager.carrying) {
          // Whoever is not delivering its Wood has something more urgent to do.
          expect(['eat', 'rest']).toContain(villager.activity);
          carriedWhile[villager.activity as 'eat' | 'rest'] += 1;
        }
      });
      // A finished Home has used up its 8 units.
      for (const home of homesOf(state)) wood += home.progress === 1 ? 8 : home.resources.wood;
      expect(wood).toBe(24);
    }

    expect(carriedWhile.eat).toBeGreaterThan(0);
    expect(carriedWhile.rest).toBeGreaterThan(0);
    // It all got done in the end.
    expect(finishedHomesOf(state).length).toBe(3);
    expect(state.villagers.every((villager) => villager.home !== null && !villager.carrying)).toBe(true);
  });

  it('do exactly the same for the same seed and the same Interventions at the same steps', () => {
    const run = () => {
      const world = createWorld(4, { map: smallMap, clock: shortDays, villagers: { startingCount: 20 } });
      advance(world, 50);
      paintHousing(world, 25, 20, 0);
      advance(world, 700);
      paintHousing(world, 20, -20, -10);
      advance(world, 1500);
      return world.state;
    };
    const first = run();
    const second = run();

    expect(homesOf(first).length).toBeGreaterThan(2);
    expect(second.buildings).toEqual(first.buildings);
    expect(second.villagers).toEqual(first.villagers);
  });
});
