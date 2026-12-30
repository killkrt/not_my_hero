/**
 * The Game loop: turns real time and the chosen speed into a number of fixed
 * Simulation steps per frame. It knows nothing about what a step does.
 */

export interface Frame {
  /** Real time since the previous frame, in seconds. Not scaled by the speed. */
  readonly realSeconds: number;
  /** How far the world is into its next step, from 0 to 1. For smooth drawing between steps. */
  readonly stepProgress: number;
}

export interface GameLoopOptions {
  /** Game time covered by one step, in seconds. */
  readonly stepSeconds: number;
  /** Advance the Simulation by exactly one step. */
  readonly advance: () => void;
  /** Called once per frame, after the steps of that frame. */
  readonly onFrame: (frame: Frame) => void;
  /** Most steps in one frame, so that a slow frame cannot snowball. */
  readonly maxStepsPerFrame?: number;
}

export interface GameLoop {
  /** Game seconds per real second: 1 is normal speed, 0 is paused. */
  speed: number;
  start(): void;
  stop(): void;
}

const DEFAULT_MAX_STEPS_PER_FRAME = 8;

export function createGameLoop(options: GameLoopOptions): GameLoop {
  const { stepSeconds, advance, onFrame } = options;
  const maxStepsPerFrame = options.maxStepsPerFrame ?? DEFAULT_MAX_STEPS_PER_FRAME;

  /** Game time owed to the Simulation and not yet stepped, in seconds. */
  let owedSeconds = 0;
  let lastFrameMs: number | null = null;
  let frameRequest: number | null = null;

  const loop: GameLoop = {
    speed: 1,
    start() {
      if (frameRequest === null) frameRequest = requestAnimationFrame(frame);
    },
    stop() {
      if (frameRequest !== null) cancelAnimationFrame(frameRequest);
      frameRequest = null;
      lastFrameMs = null;
    },
  };

  function frame(nowMs: number): void {
    const realSeconds = lastFrameMs === null ? 0 : (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;

    owedSeconds += realSeconds * loop.speed;
    let steps = Math.floor(owedSeconds / stepSeconds);
    if (steps > maxStepsPerFrame) {
      // Too far behind: do what fits in a frame and forget the rest.
      steps = maxStepsPerFrame;
      owedSeconds = 0;
    } else {
      owedSeconds -= steps * stepSeconds;
    }
    for (let step = 0; step < steps; step++) advance();

    onFrame({ realSeconds, stepProgress: owedSeconds / stepSeconds });
    frameRequest = requestAnimationFrame(frame);
  }

  return loop;
}
