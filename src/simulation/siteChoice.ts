import { cellAt, forEachFootprintCell, isInsideMap, pickDirection } from './grid';
import type { Footprint, Grid } from './grid';
import { plantsInReach } from './harvest';
import type { Harvest, Plant } from './harvest';
import type { Random } from './random';
import type { BuildingSettings, ConstructionSettings, SitePreferences, TrailSettings } from './settings';
import type { Building } from './state';
import { zoneCodes } from './zones';
import type { WritableZoneField, ZoneType } from './zones';

/** A spot where a Building could stand, with what the preferences need to know about it. */
interface Spot {
  readonly footprint: Footprint;
  /** Difference in height between the highest and the lowest cell of the footprint, in metres. */
  readonly heightDifference: number;
}

/** What the workers of a hut will gather around it. */
export interface Gathering {
  readonly harvest: Harvest;
  /** How far from the hut they go, in metres. */
  readonly workRadius: number;
  /** See `HutSettings`. */
  readonly plantsNeeded: number;
  readonly plantsWanted: number;
}

/** Below about this slope the ground hardly matters for which way a Building is turned. */
const LEVEL_SLOPE = 0.05;

/**
 * Chooses where a new Building stands. It tries random spots of the matching
 * Zone, drops those where the Building cannot stand, scores the others and
 * takes the best.
 *
 * The score of a spot is the sum of `terms`, each from 0 to 1, times the
 * weights that the Building type has for them in the settings (`site`). To add
 * a preference, add its weight to `SitePreferences` and its term here.
 */
export class SiteChooser {
  /** The cells of each Zone Type where the People can go, and the revision of the Zone field they were read at. */
  private readonly zoneCells = new Map<ZoneType, { revision: number; cells: number[] }>();

  /** What the hut that a spot is being chosen for gathers, and the plants that have something to give now. */
  private gathering: (Gathering & { readonly ready: readonly Plant[] }) | null = null;

  private readonly terms: Record<keyof SitePreferences, (spot: Spot) => number> = {
    level: ({ heightDifference }) => 1 - heightDifference / this.settings.maxHeightDifference,
    nearCamp: ({ footprint }) => {
      const { halfwayDistance } = this.settings;
      return halfwayDistance / (halfwayDistance + metresBetween(footprint, this.camp));
    },
    nearTrails: ({ footprint }) => this.closenessToTrails(footprint),
    apart: ({ footprint }) => Math.min(this.gapToNearestBuilding(footprint) / this.settings.roomyGap, 1),
    nearHarvest: ({ footprint }) => this.closenessToHarvest(footprint),
  };

  constructor(
    private readonly settings: ConstructionSettings,
    private readonly trails: TrailSettings,
    private readonly grid: Grid,
    private readonly zones: WritableZoneField,
    private readonly camp: Building,
    private readonly buildings: readonly Building[],
    /** The trees and berry bushes there are now: nothing is built on top of them. */
    private readonly plants: () => readonly (readonly { readonly x: number; readonly y: number }[])[],
    private readonly random: Random,
  ) {}

  /**
   * The best spot found for a Building in a Zone of the given type, or null when there is none. For a hut, tell what
   * it gathers: a spot from where its workers would find too little is no spot for it.
   */
  choose(building: BuildingSettings, zoneType: ZoneType, gathering: Gathering | null = null): Footprint | null {
    const cells = this.cellsOf(zoneType);
    if (cells.length === 0) return null;

    this.gathering = null;
    if (gathering) {
      const { harvest } = gathering;
      const ready = harvest.plants.filter((plant) => harvest.unitsOn(plant) > 0);
      if (ready.length < gathering.plantsNeeded) return null;
      this.gathering = { ...gathering, ready };
    }

    const plantCells = new Set<number>();
    for (const list of this.plants()) for (const plant of list) plantCells.add(cellAt(this.grid, plant.x, plant.y));

    let best: Footprint | null = null;
    let bestScore = -Infinity;
    for (let tried = 0; tried < this.settings.spotsTried; tried++) {
      const cell = cells[Math.floor(this.random.next() * cells.length)];
      const spot = this.surveySpot(building, zoneCodes[zoneType], cell, plantCells);
      if (!spot) continue;
      const score = this.score(spot, building.site);
      // Last, because it takes longest: only a spot that would win is looked at that closely.
      if (score > bestScore && this.hasHarvest(spot.footprint)) {
        bestScore = score;
        best = spot.footprint;
      }
    }
    return best;
  }

  /** Whether the workers of a hut on this spot could walk to enough plants. For any other Building, always. */
  private hasHarvest(footprint: Footprint): boolean {
    const { gathering, grid } = this;
    return !gathering || plantsInReach(grid, footprint, gathering.workRadius, gathering.ready).length >= gathering.plantsNeeded;
  }

  private score(spot: Spot, preferences: SitePreferences): number {
    let score = 0;
    for (const name of Object.keys(this.terms) as (keyof SitePreferences)[]) {
      if (preferences[name] !== 0) score += preferences[name] * this.terms[name](spot);
    }
    return score;
  }

  /** The cells of a Zone Type on the People's own landmass. The whole map is read again only after a Zone changed. */
  private cellsOf(zoneType: ZoneType): readonly number[] {
    const { zones, grid, camp } = this;
    const known = this.zoneCells.get(zoneType);
    if (known && known.revision === zones.revision) return known.cells;
    const code = zoneCodes[zoneType];
    const home = grid.landmass[cellAt(grid, camp.x, camp.y)];
    const cells: number[] = [];
    for (let cell = 0; cell < zones.cells.length; cell++) {
      if (zones.cells[cell] === code && grid.landmass[cell] === home) cells.push(cell);
    }
    this.zoneCells.set(zoneType, { revision: zones.revision, cells });
    return cells;
  }

  /** Put the Building somewhere in a cell, turned to suit the ground. Returns null when it cannot stand there. */
  private surveySpot(
    building: BuildingSettings,
    zoneCode: number,
    cell: number,
    plantCells: ReadonlySet<number>,
  ): Spot | null {
    const { grid, zones, settings, random } = this;
    const { width, depth } = building;
    const cx = cell % grid.size;
    const x = cx + random.next();
    const y = (cell - cx) / grid.size + random.next();

    // The footprint and the clear ground around it have to be on the map, whichever way it is turned.
    const reach = halfDiagonal(width, depth) + settings.clearance * Math.SQRT2 + 1;
    if (!isInsideMap(grid, x - reach, y - reach) || !isInsideMap(grid, x + reach, y + reach)) return null;

    const axis = this.pickAxis(x, y, Math.min(width, depth) / 2);
    const footprint: Footprint = { x, y, width, depth, axisX: axis.x, axisY: axis.y };

    let stands = true;
    let lowest = Infinity;
    let highest = -Infinity;
    forEachFootprintCell(grid, footprint, (under) => {
      if (zones.cells[under] !== zoneCode || plantCells.has(under)) stands = false;
      lowest = Math.min(lowest, grid.heights[under]);
      highest = Math.max(highest, grid.heights[under]);
    });
    if (!stands || highest - lowest > settings.maxHeightDifference) return null;

    // Water and other Buildings keep their distance, so there is always a way around this one.
    const withClearance = { ...footprint, width: width + 2 * settings.clearance, depth: depth + 2 * settings.clearance };
    forEachFootprintCell(grid, withClearance, (near) => {
      if (grid.buildBlocked[near]) stands = false;
    });
    return stands ? { footprint, heightDifference: highest - lowest } : null;
  }

  /** Which way to turn a Building: along the slope's level line where the ground is steep, any way where it is flat. */
  private pickAxis(x: number, y: number, probe: number): { x: number; y: number } {
    const { grid, random } = this;
    const heightAt = (px: number, py: number) => grid.heights[cellAt(grid, px, py)];
    const levelX = -(heightAt(x, y + probe) - heightAt(x, y - probe)) / (2 * probe);
    const levelY = (heightAt(x + probe, y) - heightAt(x - probe, y)) / (2 * probe);
    const any = pickDirection(random);
    // A Building turned half way round fits the same: take the side that agrees with the level line.
    const side = any.x * levelX + any.y * levelY < 0 ? -LEVEL_SLOPE : LEVEL_SLOPE;
    const axisX = any.x * side + levelX;
    const axisY = any.y * side + levelY;
    const length = Math.sqrt(axisX * axisX + axisY * axisY);
    return { x: axisX / length, y: axisY / length };
  }

  /** 1 beside a Trail, down to 0 at `trailReach` metres from it. Standing on top of a Trail is worth nothing. */
  private closenessToTrails(footprint: Footprint): number {
    const { grid, settings, trails } = this;
    const { x, y, width, depth, axisX, axisY } = footprint;
    const reach = halfDiagonal(width, depth) + settings.trailReach;
    const firstX = Math.max(Math.floor(x - reach), 0);
    const lastX = Math.min(Math.floor(x + reach), grid.size - 1);
    const firstY = Math.max(Math.floor(y - reach), 0);
    const lastY = Math.min(Math.floor(y + reach), grid.size - 1);
    let nearest = settings.trailReach;
    for (let cy = firstY; cy <= lastY; cy++) {
      for (let cx = firstX; cx <= lastX; cx++) {
        if (grid.trailWear[cy * grid.size + cx] < trails.threshold) continue;
        const dx = cx + 0.5 - x;
        const dy = cy + 0.5 - y;
        const outAlong = Math.max(Math.abs(dx * axisX + dy * axisY) - width / 2, 0);
        const outAcross = Math.max(Math.abs(dy * axisX - dx * axisY) - depth / 2, 0);
        const gap = Math.sqrt(outAlong * outAlong + outAcross * outAcross);
        if (gap === 0) return 0;
        nearest = Math.min(nearest, gap);
      }
    }
    return 1 - nearest / settings.trailReach;
  }

  /** From 0 to 1: each plant within the work radius counts, fully beside the hut and down to nothing at the edge. */
  private closenessToHarvest({ x, y }: Footprint): number {
    if (!this.gathering) return 0;
    const { ready, workRadius, plantsWanted } = this.gathering;
    let found = 0;
    for (const plant of ready) {
      const dx = plant.x - x;
      const dy = plant.y - y;
      const squared = dx * dx + dy * dy;
      if (squared < workRadius * workRadius) found += 1 - Math.sqrt(squared) / workRadius;
    }
    return Math.min(found / Math.max(plantsWanted, 1), 1);
  }

  /** About how many metres of open ground there are to the nearest Building, measured from corner to corner. */
  private gapToNearestBuilding(footprint: Footprint): number {
    let nearest = Infinity;
    for (const building of this.buildings) {
      const corners = halfDiagonal(footprint.width, footprint.depth) + halfDiagonal(building.width, building.depth);
      nearest = Math.min(nearest, metresBetween(footprint, building) - corners);
    }
    return Math.max(nearest, 0);
  }
}

function halfDiagonal(width: number, depth: number): number {
  return Math.sqrt(width * width + depth * depth) / 2;
}

function metresBetween(a: { readonly x: number; readonly y: number }, b: { readonly x: number; readonly y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
