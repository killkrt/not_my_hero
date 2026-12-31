/** A point in the world: a ground position in metres (as in the Simulation state) and a height. */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

/** Where the camera stands and what it looks at. */
export interface CameraView {
  readonly eye: WorldPoint;
  readonly target: WorldPoint;
}
