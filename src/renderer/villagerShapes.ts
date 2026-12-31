import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Resource } from '../simulation';
import { BERRY_COLOR } from './plantShapes';

/** The figure of a Villager and what it can have in its hands. A figure looks towards +z, and is about 1.8 m tall. */

const SKIN = 0xd9a47c;
const HAIR = 0x5b3b22;
const HOSE = 0x5c4a38;
const SHOES = 0x3b2a1e;
const BELT = 0x4a3220;

/** Where the legs and the arms turn, as a height in metres. */
const HIP = 0.8;
const SHOULDER = 1.36;

interface Piece {
  readonly shape: THREE.BufferGeometry;
  /** As 0xRRGGBB. White pieces take the colour of the clothes. */
  readonly color: number;
  /** Whether it takes the colour of the clothes. */
  readonly isDyed?: boolean;
  /** Which way it swings while walking, 1 or -1, and about which height. */
  readonly swing?: 1 | -1;
  readonly pivot?: number;
}

function assemble(pieces: readonly Piece[]): THREE.BufferGeometry {
  return mergeGeometries(
    pieces.map(({ shape, color, isDyed = false, swing = 0, pivot = 0 }) => {
      const geometry = shape.index ? shape.toNonIndexed() : shape;
      geometry.deleteAttribute('uv');
      const count = geometry.getAttribute('position').count;
      const { r, g, b } = new THREE.Color(color);
      const each = (values: readonly number[]) =>
        new THREE.Float32BufferAttribute(Array.from({ length: count }, () => values).flat(), values.length);
      geometry.setAttribute('color', each([r, g, b]));
      geometry.setAttribute('dyed', each([isDyed ? 1 : 0]));
      geometry.setAttribute('swing', each([swing, pivot]));
      return geometry;
    }),
  );
}

export function villagerFigure(): THREE.BufferGeometry {
  const sides = [1, -1] as const;
  return assemble([
    ...sides.flatMap((side): Piece[] => [
      { shape: new THREE.CylinderGeometry(0.1, 0.08, HIP, 6).translate(side * 0.12, HIP / 2, 0), color: HOSE, swing: side, pivot: HIP },
      { shape: new THREE.BoxGeometry(0.15, 0.12, 0.3).translate(side * 0.12, 0.06, 0.05), color: SHOES, swing: side, pivot: HIP },
      {
        shape: new THREE.CylinderGeometry(0.075, 0.07, 0.6, 6).translate(0, -0.27, 0).rotateZ(side * 0.2).translate(side * 0.27, SHOULDER, 0),
        color: 0xffffff,
        isDyed: true,
        swing: side === 1 ? -1 : 1,
        pivot: SHOULDER,
      },
      { shape: new THREE.IcosahedronGeometry(0.075, 1).translate(side * 0.39, SHOULDER - 0.6, 0), color: SKIN, swing: side === 1 ? -1 : 1, pivot: SHOULDER },
    ]),
    // The tunic, wide at its hem, with a belt.
    { shape: new THREE.CylinderGeometry(0.2, 0.25, 0.52, 9).scale(1, 1, 0.8).translate(0, 1.18, 0), color: 0xffffff, isDyed: true },
    { shape: new THREE.CylinderGeometry(0.24, 0.34, 0.4, 9).scale(1, 1, 0.85).translate(0, 0.76, 0), color: 0xffffff, isDyed: true },
    { shape: new THREE.CylinderGeometry(0.255, 0.255, 0.07, 9).scale(1, 1, 0.86).translate(0, 0.95, 0), color: BELT },
    { shape: new THREE.IcosahedronGeometry(0.17, 2).scale(0.92, 1.08, 0.96).translate(0, 1.6, 0.01), color: SKIN },
    { shape: new THREE.SphereGeometry(0.195, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.45).translate(0, 1.63, -0.015), color: HAIR },
  ]);
}

/** What a Villager carries is held in front of its chest: Wood as a log, Berries as a basketful. */
export const loadShapes: Record<Resource, () => THREE.BufferGeometry> = {
  wood: () =>
    assemble([
      { shape: new THREE.CylinderGeometry(0.14, 0.15, 1.3, 7).rotateZ(Math.PI / 2).translate(0, 1.12, 0.38), color: 0x85592f },
      { shape: new THREE.CylinderGeometry(0.115, 0.115, 1.32, 7).rotateZ(Math.PI / 2).translate(0, 1.12, 0.38), color: 0xd2ab74 },
    ]),
  berries: () =>
    assemble([
      { shape: new THREE.CylinderGeometry(0.29, 0.2, 0.28, 9).translate(0, 1.02, 0.42), color: 0xa97e45 },
      { shape: new THREE.IcosahedronGeometry(0.26, 1).scale(1, 0.6, 1).translate(0, 1.17, 0.42), color: BERRY_COLOR },
    ]),
};

/** An axe that also does as a hammer. It points up from the hand, which is at the origin, with its head at the far end. */
export function toolShape(): THREE.BufferGeometry {
  return assemble([
    { shape: new THREE.BoxGeometry(0.06, 1, 0.06).translate(0, 0.42, 0), color: 0x8a6239 },
    { shape: new THREE.BoxGeometry(0.07, 0.22, 0.34).translate(0, 0.86, 0.12), color: 0x9aa0a6 },
  ]);
}

/** One material for the figures and what they hold. Legs and arms swing by the angle in `stride`, in radians. */
export function createVillagerMaterial(): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float dyed;
        attribute vec2 swing;
        attribute float stride;`,
      )
      .replace(
        '#include <color_vertex>',
        `vColor = vec4(color, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor, dyed);
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swung = swing.x * stride;
        float below = transformed.y - swing.y;
        transformed.yz = mix(transformed.yz, vec2(swing.y + below * cos(swung) - transformed.z * sin(swung), below * sin(swung) + transformed.z * cos(swung)), abs(swing.x));`,
      );
  };
  return material;
}
