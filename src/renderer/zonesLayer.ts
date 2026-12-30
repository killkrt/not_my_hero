import type * as THREE from 'three';
import { zoneCodes } from '../simulation';
import type { Terrain, WorldState, ZoneType } from '../simulation';
import { createGroundTint } from './groundTint';

/** The colour of each Zone Type, on the ground and wherever the HUD names it. */
export const zoneColors: Readonly<Record<ZoneType, number>> = {
  housing: 0xffa424,
  foraging: 0x8f45ff,
};

/** Zones as soft-edged tints on the ground, each Zone Type in its own colour. */
export interface ZonesLayer {
  readonly object: THREE.Object3D;
  /** Make the tints match the Zone field in the state. */
  sync(state: WorldState): void;
}

export function createZonesLayer(terrainGeometry: THREE.BufferGeometry, terrain: Terrain): ZonesLayer {
  // The picture has two bytes per cell: the first is 255 where the cell is Housing, the second where it is Foraging.
  const tint = createGroundTint(terrainGeometry, terrain, {
    colors: [zoneColors.housing, zoneColors.foraging],
    fillStrength: 0.5,
    edgeStrength: 0.36,
    renderOrder: -1,
  });
  const { texels } = tint;

  // What is on screen now. The picture is only redrawn when the Zone field changes.
  let drawnRevision = 0;

  return {
    object: tint.object,
    sync(state) {
      const { cells, revision } = state.zones;
      if (revision === drawnRevision) return;
      drawnRevision = revision;

      for (let cell = 0; cell < cells.length; cell++) {
        const code = cells[cell];
        texels[cell * 2] = code === zoneCodes.housing ? 255 : 0;
        texels[cell * 2 + 1] = code === zoneCodes.foraging ? 255 : 0;
      }
      tint.changed();
    },
  };
}
