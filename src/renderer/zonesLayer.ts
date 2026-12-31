import { zoneCodes } from '../simulation';
import type { WorldState } from '../simulation';
import { FIELD_COUNT, FORAGING_FIELD, HOUSING_FIELD } from './groundFields';
import type { GroundFields } from './groundFields';

/** Zones as soft-edged tints on the ground, each Zone Type in its own colour. */
export interface ZonesLayer {
  /** Make the tints match the Zone field in the state. */
  sync(state: WorldState): void;
}

export function createZonesLayer(fields: GroundFields): ZonesLayer {
  const { texels } = fields;
  // What is on screen now. The picture is only written again when the Zone field changes.
  let drawnRevision = 0;

  return {
    sync(state) {
      const { cells, revision } = state.zones;
      if (revision === drawnRevision) return;
      drawnRevision = revision;

      const { housing, foraging } = zoneCodes;
      for (let cell = 0; cell < cells.length; cell++) {
        const code = cells[cell];
        texels[cell * FIELD_COUNT + HOUSING_FIELD] = code === housing ? 255 : 0;
        texels[cell * FIELD_COUNT + FORAGING_FIELD] = code === foraging ? 255 : 0;
      }
      fields.changed();
    },
  };
}
