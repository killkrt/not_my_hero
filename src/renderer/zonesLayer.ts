import type * as THREE from 'three';
import { zoneCodes, zoneTypes } from '../simulation';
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
  // The picture has a byte per cell for each Zone Type: 255 where the cell is of that type.
  const tint = createGroundTint(terrainGeometry, terrain, {
    colors: zoneTypes.map((type) => zoneColors[type]),
    fillStrength: 0.5,
    edgeStrength: 0.36,
    renderOrder: -1,
  });
  const { texels } = tint;
  const codes = zoneTypes.map((type) => zoneCodes[type]);

  // What is on screen now. The picture is only redrawn when the Zone field changes.
  let drawnRevision = 0;

  return {
    object: tint.object,
    sync(state) {
      const { cells, revision } = state.zones;
      if (revision === drawnRevision) return;
      drawnRevision = revision;

      for (let cell = 0; cell < cells.length; cell++) {
        for (let index = 0; index < codes.length; index++) {
          texels[cell * codes.length + index] = cells[cell] === codes[index] ? 255 : 0;
        }
      }
      tint.changed();
    },
  };
}
