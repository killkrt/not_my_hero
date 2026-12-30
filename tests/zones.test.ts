import { describe, expect, it } from 'vitest';
import { createWorld, NO_ZONE, zoneCodes, zoneTypeAt } from '../src/simulation';
import type { World, ZoneType } from '../src/simulation';

/** A small world with no water at all: every cell is land. */
function dryWorld(): World {
  return createWorld(7, { map: { size: 128, waterLevel: -1000 } });
}

/** A cell is water when its height is below the fixed water level (spec, user story 5). */
function isWater(world: World, cx: number, cy: number): boolean {
  const { terrain } = world.state;
  return terrain.heights[cy * terrain.size + cx] < terrain.waterLevel;
}

/** A water cell with land right beside it, well inside the map. */
function findShoreCell(world: World): { cx: number; cy: number } {
  const { size } = world.state.terrain;
  for (let cy = 16; cy < size - 16; cy++) {
    for (let cx = 16; cx < size - 16; cx++) {
      if (isWater(world, cx, cy) && !isWater(world, cx + 1, cy)) return { cx, cy };
    }
  }
  throw new Error('this map has no shore');
}

/** How many cells of the map have the given Zone Type (`null`: no Zone). */
function countCells(world: World, zoneType: ZoneType | null): number {
  const { size } = world.state.terrain;
  let count = 0;
  for (let cy = 0; cy < size; cy++) {
    for (let cx = 0; cx < size; cx++) {
      if (zoneTypeAt(world.state, cx + 0.5, cy + 0.5) === zoneType) count++;
    }
  }
  return count;
}

describe('painting a Zone', () => {
  it('zones the land under the brush with the chosen Zone Type', () => {
    const world = dryWorld();
    expect(zoneTypeAt(world.state, 60.5, 60.5)).toBeNull();

    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });

    expect(zoneTypeAt(world.state, 60.5, 60.5)).toBe('housing');
  });

  it('zones a round shape: every cell whose centre is within the radius, and no other', () => {
    const world = dryWorld();

    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'foraging' });

    // 3 m east of the centre is inside the radius, 4 m is outside.
    expect(zoneTypeAt(world.state, 63.5, 60.5)).toBe('foraging');
    expect(zoneTypeAt(world.state, 64.5, 60.5)).toBeNull();
    expect(zoneTypeAt(world.state, 60.5, 57.5)).toBe('foraging');
    expect(zoneTypeAt(world.state, 60.5, 56.5)).toBeNull();
    // Along the diagonal the brush reaches less far: it is a disc, not a square.
    expect(zoneTypeAt(world.state, 62.5, 62.5)).toBe('foraging');
    expect(zoneTypeAt(world.state, 63.5, 63.5)).toBeNull();
    // A disc of radius 3.2 m around a cell centre covers 37 cell centres.
    expect(countCells(world, 'foraging')).toBe(37);
  });

  it('never zones water: a stroke across a shore zones the land and leaves the water', () => {
    const world = createWorld(7, { map: { size: 256 } });
    const shore = findShoreCell(world);
    const radius = 8;

    world.submit({ kind: 'paintZone', x: shore.cx + 0.5, y: shore.cy + 0.5, radius, zoneType: 'housing' });

    let zonedLand = 0;
    let waterUnderBrush = 0;
    for (let cy = shore.cy - radius; cy <= shore.cy + radius; cy++) {
      for (let cx = shore.cx - radius; cx <= shore.cx + radius; cx++) {
        const zoneType = zoneTypeAt(world.state, cx + 0.5, cy + 0.5);
        if (isWater(world, cx, cy)) {
          waterUnderBrush++;
          if (zoneType !== null) throw new Error(`water cell (${cx}, ${cy}) is zoned as ${zoneType}`);
        } else if (zoneType === 'housing') {
          zonedLand++;
        }
      }
    }
    expect(waterUnderBrush).toBeGreaterThan(0);
    expect(zonedLand).toBeGreaterThan(0);
  });

  it('zones nothing on a map that is all water', () => {
    const world = createWorld(7, { map: { size: 128, waterLevel: 1000 } });

    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 10, zoneType: 'foraging' });

    expect(countCells(world, 'foraging')).toBe(0);
  });

  it('replaces the Zone Type where a new stroke goes over an older Zone', () => {
    const world = dryWorld();
    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });

    world.submit({ kind: 'paintZone', x: 64.5, y: 60.5, radius: 3.2, zoneType: 'foraging' });

    // Where the strokes overlap, the newer one wins.
    expect(zoneTypeAt(world.state, 62.5, 60.5)).toBe('foraging');
    // Outside the newer stroke, the older Zone stays.
    expect(zoneTypeAt(world.state, 58.5, 60.5)).toBe('housing');
    expect(countCells(world, 'foraging')).toBe(37);
  });

  it('only zones the part of a stroke that is on the map', () => {
    const world = dryWorld();

    world.submit({ kind: 'paintZone', x: 0, y: 0, radius: 1.6, zoneType: 'housing' });
    world.submit({ kind: 'paintZone', x: 128, y: 64.5, radius: 1, zoneType: 'foraging' });
    world.submit({ kind: 'paintZone', x: -500, y: 900, radius: 20, zoneType: 'foraging' });

    // The corner stroke reaches the cell centres at 0.5 and 1.5 m, but not the one at (1.5, 1.5).
    expect(zoneTypeAt(world.state, 0.5, 0.5)).toBe('housing');
    expect(countCells(world, 'housing')).toBe(3);
    // The stroke on the east edge must not spill onto the west edge of the next row.
    expect(zoneTypeAt(world.state, 127.5, 64.5)).toBe('foraging');
    expect(countCells(world, 'foraging')).toBe(1);
  });
});

describe('erasing a Zone', () => {
  it('clears the Zone under the eraser, whatever its Zone Type, and leaves the rest', () => {
    const world = dryWorld();
    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });
    world.submit({ kind: 'paintZone', x: 60.5, y: 70.5, radius: 3.2, zoneType: 'foraging' });

    world.submit({ kind: 'eraseZone', x: 60.5, y: 65.5, radius: 3.2 });

    // The eraser reaches 3 m north and south: the near edge of each Zone goes.
    expect(zoneTypeAt(world.state, 60.5, 63.5)).toBeNull();
    expect(zoneTypeAt(world.state, 60.5, 67.5)).toBeNull();
    // 4 m away, both Zones are untouched.
    expect(zoneTypeAt(world.state, 60.5, 61.5)).toBe('housing');
    expect(zoneTypeAt(world.state, 60.5, 69.5)).toBe('foraging');
  });

  it('removes a whole Zone when the eraser covers it', () => {
    const world = dryWorld();
    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });

    world.submit({ kind: 'eraseZone', x: 61.5, y: 60.5, radius: 6 });

    expect(countCells(world, null)).toBe(128 * 128);
  });
});

describe('Interventions and time', () => {
  it('take effect when submitted, without a step, so the brush works while paused', () => {
    const world = dryWorld();

    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });
    expect(world.state.step).toBe(0);
    expect(countCells(world, 'housing')).toBe(37);

    world.submit({ kind: 'eraseZone', x: 60.5, y: 60.5, radius: 3.2 });
    expect(world.state.step).toBe(0);
    expect(countCells(world, 'housing')).toBe(0);
  });

  it('leave a Zone in place as time passes', () => {
    const world = dryWorld();
    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'foraging' });

    for (let step = 0; step < 50; step++) world.advance();

    expect(countCells(world, 'foraging')).toBe(37);
  });

  it('give an identical Zone field for the same seed and the same Interventions at the same steps', () => {
    const play = (): World => {
      const world = createWorld(7, { map: { size: 256 } });
      world.submit({ kind: 'paintZone', x: 100, y: 90, radius: 30, zoneType: 'housing' });
      for (let step = 0; step < 5; step++) world.advance();
      world.submit({ kind: 'paintZone', x: 120, y: 100, radius: 25, zoneType: 'foraging' });
      world.advance();
      world.submit({ kind: 'eraseZone', x: 110, y: 80, radius: 12 });
      return world;
    };

    const first = play();
    const second = play();

    expect(countCells(first, 'housing')).toBeGreaterThan(0);
    expect(countCells(first, 'foraging')).toBeGreaterThan(0);
    expect(second.state.zones.cells).toEqual(first.state.zones.cells);
  });
});

describe('the Zone field in the state', () => {
  it('starts with no Zone anywhere', () => {
    const world = createWorld(7, { map: { size: 256 } });

    expect(world.state.zones.cells.length).toBe(256 * 256);
    expect(countCells(world, null)).toBe(256 * 256);
  });

  it('holds one code per cell, row by row, as listed in `zoneCodes`', () => {
    const world = dryWorld();
    world.submit({ kind: 'paintZone', x: 10.5, y: 20.5, radius: 0.1, zoneType: 'housing' });
    world.submit({ kind: 'paintZone', x: 30.5, y: 40.5, radius: 0.1, zoneType: 'foraging' });

    const { cells } = world.state.zones;
    expect(cells[20 * 128 + 10]).toBe(zoneCodes.housing);
    expect(cells[40 * 128 + 30]).toBe(zoneCodes.foraging);
    expect(cells[0]).toBe(NO_ZONE);
    expect(new Set([NO_ZONE, zoneCodes.housing, zoneCodes.foraging]).size).toBe(3);
  });

  it('counts its changes, so a reader can tell when to look again', () => {
    const world = dryWorld();
    const before = world.state.zones.revision;

    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });
    const afterPaint = world.state.zones.revision;
    expect(afterPaint).toBeGreaterThan(before);

    // The same stroke again changes nothing, and neither does erasing bare land.
    world.submit({ kind: 'paintZone', x: 60.5, y: 60.5, radius: 3.2, zoneType: 'housing' });
    world.submit({ kind: 'eraseZone', x: 20.5, y: 20.5, radius: 3.2 });
    expect(world.state.zones.revision).toBe(afterPaint);

    world.submit({ kind: 'eraseZone', x: 60.5, y: 60.5, radius: 1 });
    expect(world.state.zones.revision).toBeGreaterThan(afterPaint);
  });
});
