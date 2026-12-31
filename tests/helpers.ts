/** What several test files share. Like the tests, it only knows the Simulation interface. */
import type { Building, Terrain, World, WorldState, ZoneType } from '../src/simulation';

export interface Position {
  readonly x: number;
  readonly y: number;
}

/** A small map is quick to generate. Steps are of 0.1 s. */
export const smallMap = { size: 256 } as const;
export const noNight = { dayLengthSeconds: 240, nightLengthSeconds: 0 } as const;
export const noNeeds = { startingLevelMax: 0, hungerPerSecond: 0, tirednessPerSecond: 0 } as const;

export function campOf(state: WorldState): Building {
  const camp = state.buildings.find((building) => building.type === 'camp');
  if (!camp) throw new Error('this world has no Camp');
  return camp;
}

export function advance(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) world.advance();
}

/** Advance until something is true. Fails when it takes more than `maxSteps`. */
export function advanceUntil(world: World, maxSteps: number, isDone: () => boolean): void {
  for (let step = 0; step < maxSteps; step++) {
    if (isDone()) return;
    world.advance();
  }
  if (!isDone()) throw new Error(`still waiting after ${maxSteps} steps`);
}

/** Paint a Zone centred `east` and `south` metres from the Camp. */
export function paint(world: World, zoneType: ZoneType, radius: number, east = 0, south = 0): void {
  const camp = campOf(world.state);
  world.submit({ kind: 'paintZone', x: camp.x + east, y: camp.y + south, radius, zoneType });
}

/** The Villagers whose Job is in a hut. */
export function workersOf(state: WorldState, hut: Building) {
  return state.villagers.filter((villager) => villager.job === hut.id);
}

export function isWater(terrain: Terrain, cx: number, cy: number): boolean {
  return terrain.heights[cy * terrain.size + cx] < terrain.waterLevel;
}

export function metresBetween(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** How far a position is from the edge of a Building's footprint, in metres. 0 when inside. */
export function distanceTo(building: Building, { x, y }: Position): number {
  const dx = x - building.x;
  const dy = y - building.y;
  const along = dx * Math.cos(building.rotation) + dy * Math.sin(building.rotation);
  const across = -dx * Math.sin(building.rotation) + dy * Math.cos(building.rotation);
  return Math.hypot(
    Math.max(Math.abs(along) - building.width / 2, 0),
    Math.max(Math.abs(across) - building.depth / 2, 0),
  );
}

/** Whether a free position is inside the rectangle a Building stands on. */
export function isInsideFootprint(building: Building, x: number, y: number): boolean {
  return distanceTo(building, { x, y }) === 0;
}

/** Points of a Building's footprint, `spacing` metres apart at most, its edges and corners included. */
export function pointsOf(building: Building, spacing = 0.25): Position[] {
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

/** Every cell that can be walked to from a position without going further than `radius` metres from `centre`. */
export function cellsWithinWalk(state: WorldState, from: Position, centre: Position, radius: number): Set<number> {
  const { size } = state.terrain;
  const start = Math.floor(from.y) * size + Math.floor(from.x);
  const reached = new Set([start]);
  const frontier = [start];
  while (frontier.length > 0) {
    const cell = frontier.pop()!;
    const cx = cell % size;
    const cy = Math.floor(cell / size);
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      const next = ny * size + nx;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || state.walkBlocked[next] || reached.has(next)) continue;
      if (metresBetween(centre, { x: nx + 0.5, y: ny + 0.5 }) > radius) continue;
      reached.add(next);
      frontier.push(next);
    }
  }
  return reached;
}
