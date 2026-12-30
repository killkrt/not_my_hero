import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Terrain } from '../simulation';
import type { WorldPoint } from './view';

/** Where the brush is and how large: a circle on the ground, in metres. */
export interface BrushCursor {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Colour of the ring, as 0xRRGGBB. */
  readonly color: number;
}

/**
 * The brush cursor: a ring laid on the ground (or on the water) that shows
 * where a stroke will land and how large it will be.
 */
export interface BrushCursorLayer {
  readonly object: THREE.Object3D;
  /** Show the ring for this cursor, or hide it with `null`. */
  show(cursor: BrushCursor | null): void;
  /** Lay the ring on the ground, as thick as it must be to read from where the eye is. */
  update(terrain: Terrain, eye: WorldPoint): void;
}

const SEGMENTS = 128;
/** Thickness of the ring, as a share of its distance from the eye. */
const THICKNESS_PER_DISTANCE = 0.004;
const MIN_THICKNESS = 0.12;
/** The ring is never thicker than this share of its radius. */
const MAX_THICKNESS_PER_RADIUS = 0.3;

export function createBrushCursorLayer(): BrushCursorLayer {
  // A ribbon: for each step around the circle, one vertex inside and one outside.
  const positions = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const indices = new Uint16Array(SEGMENTS * 6);
  for (let segment = 0; segment < SEGMENTS; segment++) {
    const a = segment * 2;
    indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], segment * 6);
  }
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const object = new THREE.Mesh(geometry, material);
  object.visible = false;
  // The ring moves every frame; its bounds are not worth keeping up to date.
  object.frustumCulled = false;
  // After the water, so the ring also shows where it lies on a lake.
  object.renderOrder = 10;

  let cursor: BrushCursor | null = null;

  return {
    object,
    show(next) {
      cursor = next;
      object.visible = next !== null;
      if (next) material.color.setHex(next.color);
    },
    update(terrain, eye) {
      if (!cursor) return;
      const { x, y, radius } = cursor;

      const centreHeight = Math.max(terrainHeightAt(terrain, x, y), terrain.waterLevel);
      const distance = Math.hypot(eye.x - x, eye.y - y, eye.height - centreHeight);
      const thickness = Math.max(
        Math.min(distance * THICKNESS_PER_DISTANCE, radius * MAX_THICKNESS_PER_RADIUS),
        MIN_THICKNESS,
      );
      // Just clear of the surface, a little more when seen from far away.
      const lift = 0.08 + thickness * 0.15;

      // The ribbon's outer rim is the brush radius, so nothing outside the ring gets painted.
      const rims = [Math.max(radius - thickness, 0), radius];
      let vertex = 0;
      for (let step = 0; step <= SEGMENTS; step++) {
        const angle = (step / SEGMENTS) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        for (const rim of rims) {
          const px = x + cos * rim;
          const py = y + sin * rim;
          positions[vertex++] = px;
          positions[vertex++] = Math.max(terrainHeightAt(terrain, px, py), terrain.waterLevel) + lift;
          positions[vertex++] = py;
        }
      }
      positionAttribute.needsUpdate = true;
    },
  };
}
