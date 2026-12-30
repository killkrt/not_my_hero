import { terrainHeightAt } from '../simulation';
import type { Terrain } from '../simulation';
import type { CameraView } from '../renderer';

/**
 * The camera, moved by the Player with mouse and keyboard.
 *
 * - Pan: W A S D or the arrow keys, or drag with the middle mouse button.
 * - Rotate: Q and E, or drag with the right mouse button (which also tilts).
 * - Zoom: the mouse wheel, or Z and X.
 *
 * The left mouse button is left free for the brush.
 *
 * The camera looks at a point on the ground. That point cannot leave the map,
 * and the camera cannot go under the ground or the water.
 */
export interface CameraControls {
  /** Apply the keys held down for `realSeconds` and return where the camera is now. */
  update(realSeconds: number): CameraView;
}

const MIN_DISTANCE = 12;
const MAX_DISTANCE = 900;
const MIN_TILT = 0.2;
const MAX_TILT = 1.5;
/** Pan speed with the keys: this many times the camera distance per second. */
const KEY_PAN_RATE = 0.9;
const KEY_ROTATE_RATE = 1.4;
const KEY_ZOOM_RATE = 1.2;
const DRAG_ROTATE_RATE = 0.005;
const WHEEL_ZOOM_RATE = 0.0012;
/** Lowest the camera may be above the ground or the water, in metres. */
const CLEARANCE = 2;

/** Where the camera starts: the point on the ground it looks at, and how far from it the camera stands. */
export interface CameraStart {
  readonly x: number;
  readonly y: number;
  readonly distance?: number;
}

export function createCameraControls(element: HTMLElement, terrain: Terrain, start?: CameraStart): CameraControls {
  const { size } = terrain;

  // The point on the ground the camera looks at, and where the camera stands around it.
  let targetX = clamp(start?.x ?? size / 2, 0, size);
  let targetY = clamp(start?.y ?? size / 2, 0, size);
  /** Direction from the target to the camera, as an angle on the ground. */
  let turn = 0.6;
  /** Angle of the camera above the horizon. */
  let tilt = 0.8;
  let distance = clamp(start?.distance ?? 260, MIN_DISTANCE, MAX_DISTANCE);

  const keysDown = new Set<string>();
  let drag: 'rotate' | 'pan' | null = null;

  function pan(right: number, forward: number): void {
    // "Forward" is away from the camera, along the ground.
    const forwardX = -Math.sin(turn);
    const forwardY = -Math.cos(turn);
    targetX = clamp(targetX + forwardX * forward - forwardY * right, 0, size);
    targetY = clamp(targetY + forwardY * forward + forwardX * right, 0, size);
  }

  function zoom(factor: number): void {
    distance = clamp(distance * factor, MIN_DISTANCE, MAX_DISTANCE);
  }

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
    keysDown.add(event.code);
  });
  window.addEventListener('keyup', (event) => keysDown.delete(event.code));
  window.addEventListener('blur', () => keysDown.clear());

  element.addEventListener('contextmenu', (event) => event.preventDefault());
  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 1 && event.button !== 2) return;
    drag = event.button === 2 ? 'rotate' : 'pan';
    element.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  element.addEventListener('pointermove', (event) => {
    if (drag === 'rotate') {
      turn -= event.movementX * DRAG_ROTATE_RATE;
      tilt = clamp(tilt + event.movementY * DRAG_ROTATE_RATE, MIN_TILT, MAX_TILT);
    } else if (drag === 'pan') {
      // Roughly one screen height of dragging crosses what the camera sees.
      const metresPerPixel = distance / Math.max(element.clientHeight, 1);
      pan(-event.movementX * metresPerPixel, event.movementY * metresPerPixel);
    }
  });
  const endDrag = (event: PointerEvent) => {
    if (drag === null) return;
    drag = null;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
  };
  element.addEventListener('pointerup', endDrag);
  element.addEventListener('pointercancel', endDrag);
  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoom(Math.exp(event.deltaY * WHEEL_ZOOM_RATE));
    },
    { passive: false },
  );

  const held = (...codes: string[]) => (codes.some((code) => keysDown.has(code)) ? 1 : 0);

  return {
    update(realSeconds) {
      const right = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
      const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
      if (right !== 0 || forward !== 0) {
        const metres = distance * KEY_PAN_RATE * realSeconds;
        pan(right * metres, forward * metres);
      }
      turn += (held('KeyQ') - held('KeyE')) * KEY_ROTATE_RATE * realSeconds;
      zoom(Math.exp((held('KeyX') - held('KeyZ')) * KEY_ZOOM_RATE * realSeconds));

      const targetHeight = Math.max(terrainHeightAt(terrain, targetX, targetY), terrain.waterLevel);
      const reach = Math.cos(tilt) * distance;
      const eyeX = targetX + Math.sin(turn) * reach;
      const eyeY = targetY + Math.cos(turn) * reach;
      const floor = Math.max(terrainHeightAt(terrain, eyeX, eyeY), terrain.waterLevel) + CLEARANCE;
      const eyeHeight = Math.max(targetHeight + Math.sin(tilt) * distance, floor);

      return {
        eye: { x: eyeX, y: eyeY, height: eyeHeight },
        target: { x: targetX, y: targetY, height: targetHeight },
      };
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}
