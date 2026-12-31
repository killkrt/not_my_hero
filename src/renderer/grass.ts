import * as THREE from 'three';
import { groundLookShader } from './groundLook';
import type { GroundLook } from './groundLook';
import { sequence } from './random';
import type { CameraView } from './view';

/**
 * Tufts of grass around where the Player looks. There is one patch of them,
 * which moves along with the view by whole metres: the graphics card works out
 * from the place of each tuft what it looks like, so a tuft stays the same
 * wherever the patch is, and the patch costs no work per frame here.
 */
export interface Grass {
  readonly object: THREE.Object3D;
  /** Move the patch to where the view is. Call it once per frame. */
  sync(view: CameraView): void;
}

/** Tufts per side of the patch, one per square metre. */
const SIDE = 150;
const BLADES = 7;
/** From this far from the eye the tufts get smaller, until at the second distance they are gone, in metres. */
const FADE_FROM = 55;
const FADE_TO = 125;

export function createGrass(look: GroundLook, seconds: { value: number }): Grass {
  const next = sequence(83);
  const positions = new Float32Array(BLADES * 9);
  const normals = new Float32Array(BLADES * 9);
  for (let blade = 0; blade < BLADES; blade++) {
    const around = (blade / BLADES + next() * 0.1) * Math.PI * 2;
    const out = 0.05 + next() * 0.28;
    const x = Math.cos(around) * out;
    const z = Math.sin(around) * out;
    const facing = next() * Math.PI;
    const width = 0.045 + next() * 0.03;
    const height = 0.55 + next() * 0.45;
    const lean = 0.1 + next() * 0.3;
    positions.set(
      [
        x - Math.cos(facing) * width, 0, z - Math.sin(facing) * width,
        x + Math.cos(facing) * width, 0, z + Math.sin(facing) * width,
        x + Math.cos(around) * lean, height, z + Math.sin(around) * lean,
      ],
      blade * 9,
    );
    // Lit like the ground they grow on.
    normals.set([0, 1, 0, 0, 1, 0, 0, 1, 0], blade * 9);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  const cells = new Float32Array(SIDE * SIDE * 2);
  for (let index = 0; index < SIDE * SIDE; index++) {
    cells[index * 2] = (index % SIDE) - SIDE / 2;
    cells[index * 2 + 1] = Math.floor(index / SIDE) - SIDE / 2;
  }
  geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2));
  geometry.instanceCount = SIDE * SIDE;

  const middle = new THREE.Vector2();
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, look.uniforms, { uMiddle: { value: middle }, uSeconds: seconds });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${groundLookShader}
        attribute vec2 cell;
        uniform vec2 uMiddle;
        uniform float uSeconds;
        varying vec3 vGrass;
        float cellHash(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec2 spot = cell + uMiddle;
        float chance = cellHash(spot);
        vec2 standing = spot + vec2(chance, cellHash(spot + 17.0));
        float ground = groundHeightAt(standing);
        vec4 lying = groundFieldsAt(standing);
        vec3 near = textureLod(uGroundDetail, standing / 6.5, 2.0).rgb;
        vec3 wide = textureLod(uGroundDetail, standing.yx / 47.0, 0.0).rgb;
        float blotch = textureLod(uGroundDetail, standing / 330.0, 0.0).g;

        // Thick in some places and thin in others, none on sand, trodden earth and beyond the map.
        float size = (0.30 + 0.42 * cellHash(spot + 5.0)) * smoothstep(0.38, 0.62, wide.g + (chance - 0.5) * 0.35);
        size *= smoothstep(0.8, 1.6, ground - uWaterLevel) * smoothstep(0.22, 0.08, lying.b) * (1.0 - 0.6 * lying.a);
        size *= smoothstep(${FADE_TO.toFixed(1)}, ${FADE_FROM.toFixed(1)}, distance(cameraPosition, vec3(standing.x, ground, standing.y)));
        vec2 isInside = step(vec2(1.0), standing) * step(standing, vec2(uMapSize - 1.0));
        size *= isInside.x * isInside.y;

        float gust = sin(uSeconds * 1.6 + dot(standing, vec2(0.23, 0.17))) + 0.5 * sin(uSeconds * 3.7 + chance * 6.0);
        float turn = chance * 6.2832;
        vec3 blade = position * vec3(1.6, 1.0, 1.6) * size;
        blade.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * blade.xz + vec2(0.8, 0.6) * gust * 0.07 * position.y * size;
        vec3 transformed = vec3(standing.x, ground - 0.02, standing.y) + blade;

        vec3 grass = mix(uLowGrass, uHighGrass, smoothstep(0.0, uHighest, ground - uWaterLevel));
        grass = grassTone(grass, 0.5 * (wide.g + blotch) + (wide.r - 0.5) * 0.12);
        grass = mix(grass, grass * vec3(0.42, 0.47, 0.44), smoothstep(0.05, 0.85, lying.a));
        grass = zoneTint(grass, lying.rg, 0.0);
        // As the ground at the root, lighter at the tip.
        vGrass = grass * mix(0.78, 1.45 + 0.35 * chance, position.y);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vGrass;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vGrass;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\n vec3 nonPerturbedNormal = normal;');
  };

  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.receiveShadow = true;
  return {
    object,
    sync({ eye, target }) {
      const dx = target.x - eye.x;
      const dy = target.y - eye.y;
      const along = Math.max(Math.hypot(dx, dy), 0.001);
      // The patch lies in front of the eye, as far as the tufts can be seen.
      const ahead = Math.min(SIDE / 2 - 8, along);
      middle.set(Math.floor(eye.x + (dx / along) * ahead), Math.floor(eye.y + (dy / along) * ahead));
      object.visible = eye.height - target.height < FADE_TO;
    },
  };
}
