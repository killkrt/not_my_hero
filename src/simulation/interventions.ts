import type { ZoneType } from './zones';

/**
 * An Intervention: an action the Deity takes on the world. It is the only way
 * anything outside the Simulation changes the world.
 *
 * Ground positions and radii are in metres, as in the state.
 */
export type Intervention = PaintZone | EraseZone;

/** One stroke of the brush: zone the land within `radius` of the centre. */
export interface PaintZone {
  readonly kind: 'paintZone';
  /** Centre of the stroke. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly zoneType: ZoneType;
}

/** One stroke of the eraser: remove every Zone within `radius` of the centre. */
export interface EraseZone {
  readonly kind: 'eraseZone';
  /** Centre of the stroke. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}
