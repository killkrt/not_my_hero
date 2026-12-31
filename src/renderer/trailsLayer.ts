import type { WorldState } from '../simulation';
import { EARTH_FIELD, FIELD_COUNT } from './groundFields';
import type { GroundFields } from './groundFields';

/**
 * Bare earth on the ground: Trails, stronger where the ground is more worn,
 * from a faint one to bare ground, and the trodden ground around Buildings.
 */
export interface TrailsLayer {
  /** Take one more look at the Trails in the state. Call it once per frame. */
  sync(state: WorldState): void;
}

/**
 * In how many frames the whole wear field is read once: about a second. The
 * wear changes all the time but slowly, so there is no need to read a million
 * cells, or to send the picture to the graphics card, more often than that.
 */
const FRAMES_PER_ROUND = 60;
/** How far the trodden ground reaches around a Building, in metres, and how bare it is right beside it. */
const YARD = 2.2;
const YARD_BARENESS = 130;

export function createTrailsLayer(fields: GroundFields): TrailsLayer {
  const { texels } = fields;
  const cellCount = texels.length / FIELD_COUNT;
  const cellsPerFrame = Math.ceil(cellCount / FRAMES_PER_ROUND);

  /** How bare the ground is because of the Buildings, for each cell. */
  const yards = new Uint8Array(cellCount);
  let buildingsSeen = 0;

  /** Buildings are only ever added, so only the new ones need a yard. */
  function layYards({ buildings, terrain: { size } }: WorldState): void {
    for (const { x, y, width, depth, rotation } of buildings.slice(buildingsSeen)) {
      const reach = Math.hypot(width, depth) / 2 + YARD;
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      for (let cy = Math.max(Math.floor(y - reach), 0); cy <= Math.min(y + reach, size - 1); cy++) {
        for (let cx = Math.max(Math.floor(x - reach), 0); cx <= Math.min(x + reach, size - 1); cx++) {
          const dx = cx + 0.5 - x;
          const dy = cy + 0.5 - y;
          const outside = Math.hypot(
            Math.max(Math.abs(dx * cos + dy * sin) - width / 2, 0),
            Math.max(Math.abs(dy * cos - dx * sin) - depth / 2, 0),
          );
          const bareness = Math.max(1 - outside / YARD, 0) * YARD_BARENESS;
          const cell = cy * size + cx;
          if (bareness > yards[cell]) yards[cell] = bareness;
        }
      }
    }
    buildingsSeen = buildings.length;
  }

  let nextCell = 0;
  let changedThisRound = false;

  return {
    sync(state) {
      if (state.buildings.length !== buildingsSeen) layYards(state);
      const { wear, maxWear } = state.trails;
      const end = Math.min(nextCell + cellsPerFrame, cellCount);
      for (let cell = nextCell; cell < end; cell++) {
        const texel = Math.max(Math.round((wear[cell] / maxWear) * 255), yards[cell]);
        const index = cell * FIELD_COUNT + EARTH_FIELD;
        if (texels[index] === texel) continue;
        texels[index] = texel;
        changedThisRound = true;
      }
      nextCell = end;
      if (nextCell < cellCount) return;

      nextCell = 0;
      if (changedThisRound) fields.changed();
      changedThisRound = false;
    },
  };
}
