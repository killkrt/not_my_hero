import type * as THREE from 'three';
import type { Terrain, WorldState } from '../simulation';
import { createGroundTint } from './groundTint';

/**
 * Trails as a tint of trodden earth on the ground, stronger where the ground
 * is more worn, from a faint track to a bare path.
 */
export interface TrailsLayer {
  readonly object: THREE.Object3D;
  /** Take one more look at the Trails in the state. Call it once per frame. */
  sync(state: WorldState): void;
}

const EARTH = 0x7d5c37;

/**
 * In how many frames the whole wear field is read once: about a second. The
 * wear changes all the time but slowly, so there is no need to read a million
 * cells, or to send the picture to the graphics card, more often than that.
 */
const FRAMES_PER_ROUND = 60;

export function createTrailsLayer(terrainGeometry: THREE.BufferGeometry, terrain: Terrain): TrailsLayer {
  const tint = createGroundTint(terrainGeometry, terrain, {
    colors: [EARTH],
    fillStrength: 0.8,
    edgeStrength: 0,
    // A Trail can be a single cell wide, and its strength follows the wear.
    blurSpacing: 0.6,
    showFrom: 0.08,
    fullFrom: 0.55,
    // Under the Zones.
    renderOrder: -2,
  });
  const { texels } = tint;
  const cellsPerFrame = Math.ceil(texels.length / FRAMES_PER_ROUND);

  let nextCell = 0;
  let changedThisRound = false;

  return {
    object: tint.object,
    sync(state) {
      const { wear, maxWear } = state.trails;
      const end = Math.min(nextCell + cellsPerFrame, texels.length);
      for (let cell = nextCell; cell < end; cell++) {
        const texel = Math.round((wear[cell] / maxWear) * 255);
        if (texels[cell] === texel) continue;
        texels[cell] = texel;
        changedThisRound = true;
      }
      nextCell = end;
      if (nextCell < texels.length) return;

      nextCell = 0;
      if (changedThisRound) tint.changed();
      changedThisRound = false;
    },
  };
}
