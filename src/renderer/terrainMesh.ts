import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Terrain } from '../simulation';
import { HIGH_GRASS, LOW_GRASS, groundLookShader } from './groundLook';
import type { GroundLook } from './groundLook';
import { hills, smoothstep } from './random';

/**
 * The land: the map, and beyond its edges a land of hills that is only there
 * to be seen, so that the world does not end in mid-air.
 */
export interface Land {
  readonly object: THREE.Object3D;
  /** Height of the ground at any point, also beyond the edges of the map. */
  heightAt(x: number, y: number): number;
}

/**
 * Distance between mesh vertices, in metres. The mesh is coarser than the
 * hidden grid: the ground has no detail finer than this, and the cells must
 * not show anyway.
 */
const VERTEX_SPACING = 2;
/** The map is drawn in square pieces with this many gaps between vertices per side, to skip those out of sight. */
const PIECE_GAPS = 64;

const LAKE_BED = new THREE.Color(0x4a5a48);
const SAND = new THREE.Color(0xb59f6c);
const ROCK = new THREE.Color(0x857d6e);
/** Woods on the hills beyond the map, too far to draw their trees; and what is furthest away. */
const FAR_WOODS = new THREE.Color(0x35502f);
const FAR_BLUE = new THREE.Color(0x5f7c93);

/** How far the land goes on beyond the map, in rings: the distance of each from the edge, in metres. */
const RINGS = [0, 4, 9, 16, 25, 36, 50, 70, 95, 125, 165, 215, 275, 350, 440, 550, 690, 860, 1070, 1330, 1650, 2050, 2550, 3200];

export function buildLand(terrain: Terrain, look: GroundLook): Land {
  const { size } = terrain;
  const middle = size / 2;

  function heightAt(x: number, y: number): number {
    const edge = terrainHeightAt(terrain, x, y);
    const beyond = Math.max(Math.abs(x - middle), Math.abs(y - middle)) - middle;
    if (beyond <= 0) return edge;
    const rolling = 9 + 30 * hills(x / 230, y / 230, 4);
    const high = smoothstep(420, 2200, beyond) * (95 + 150 * hills(x / 760 + 5, y / 760, 3));
    return edge + (rolling + high - edge) * smoothstep(0, 240, beyond);
  }

  const material = landMaterial(look);
  const object = new THREE.Group();
  const map = mapPieces(terrain, material);
  object.add(...map.pieces);
  object.add(...surroundings(terrain, heightAt, map.normalAt, material));
  return { object, heightAt };
}

/** Colour of the ground, and which detail it has: x how sandy it is, y how rocky. */
function paintGround(aboveWater: number, upness: number, highest: number, color: THREE.Color): { sandy: number; rocky: number } {
  const sandy = smoothstep(1.1, 0.25, aboveWater);
  const rocky = smoothstep(0.92, 0.8, upness);
  color.copy(LOW_GRASS).lerp(HIGH_GRASS, smoothstep(0, highest, aboveWater));
  color.lerp(ROCK, rocky);
  color.lerp(SAND, sandy);
  color.lerp(LAKE_BED, smoothstep(0, -2.5, aboveWater));
  return { sandy, rocky };
}

function mapPieces(terrain: Terrain, material: THREE.Material) {
  const { size, waterLevel } = terrain;
  const side = Math.ceil(size / VERTEX_SPACING) + 1;
  const along = (index: number) => Math.min(index * VERTEX_SPACING, size);

  const heights = new Float32Array(side * side);
  let highest = -Infinity;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const height = terrainHeightAt(terrain, along(i), along(j));
      heights[j * side + i] = height;
      if (height > highest) highest = height;
    }
  }
  /** Which way the ground faces at a vertex, from the heights on either side of it. */
  const normalAt = (i: number, j: number, normal: THREE.Vector3): THREE.Vector3 => {
    const west = Math.max(i - 1, 0);
    const east = Math.min(i + 1, side - 1);
    const north = Math.max(j - 1, 0);
    const south = Math.min(j + 1, side - 1);
    return normal
      .set(
        (heights[j * side + west] - heights[j * side + east]) / ((east - west) * VERTEX_SPACING),
        1,
        (heights[north * side + i] - heights[south * side + i]) / ((south - north) * VERTEX_SPACING),
      )
      .normalize();
  };

  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  const pieces: THREE.Mesh[] = [];
  for (let top = 0; top < side - 1; top += PIECE_GAPS) {
    for (let left = 0; left < side - 1; left += PIECE_GAPS) {
      const columns = Math.min(PIECE_GAPS, side - 1 - left) + 1;
      const rows = Math.min(PIECE_GAPS, side - 1 - top) + 1;
      const vertices = new GroundVertices(columns * rows);
      for (let j = top; j < top + rows; j++) {
        for (let i = left; i < left + columns; i++) {
          const height = heights[j * side + i];
          normalAt(i, j, normal);
          const cover = paintGround(height - waterLevel, normal.y, highest - waterLevel, color);
          vertices.add(along(i), height, along(j), normal, color, cover.sandy, cover.rocky);
        }
      }
      pieces.push(groundMesh(vertices.geometry(gridIndices(columns, rows)), material));
    }
  }
  return { pieces, normalAt };
}

/** The land beyond the map: rings around it, each a larger square than the one before, in four sides. */
function surroundings(
  terrain: Terrain,
  heightAt: (x: number, y: number) => number,
  normalAtEdge: (i: number, j: number, normal: THREE.Vector3) => THREE.Vector3,
  material: THREE.Material,
): THREE.Mesh[] {
  const { size, waterLevel } = terrain;
  const middle = size / 2;
  const gaps = Math.ceil(size / VERTEX_SPACING);
  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  return [0, 1, 2, 3].map((sideIndex) => {
    const vertices = new GroundVertices((gaps + 1) * RINGS.length);
    for (const ring of RINGS) {
      const spread = 1 + ring / middle;
      for (let step = 0; step <= gaps; step++) {
        // Around the map: along the north edge, the east one, the south one and the west one.
        const [i, j] = [[step, 0], [gaps, step], [gaps - step, gaps], [0, gaps - step]][sideIndex];
        const x = middle + (Math.min(i * VERTEX_SPACING, size) - middle) * spread;
        const y = middle + (Math.min(j * VERTEX_SPACING, size) - middle) * spread;
        const height = heightAt(x, y);
        if (ring === 0) {
          normalAtEdge(i, j, normal);
        } else {
          const reach = 1 + ring * 0.02;
          normal
            .set(
              (heightAt(x - reach, y) - heightAt(x + reach, y)) / (2 * reach),
              1,
              (heightAt(x, y - reach) - heightAt(x, y + reach)) / (2 * reach),
            )
            .normalize();
        }
        const { sandy, rocky } = paintGround(height - waterLevel, Math.max(normal.y, 0.9), 40, color);
        const woods = smoothstep(-0.05, 0.25, hills(x / 170 + 40, y / 170, 3)) * smoothstep(120, 420, ring) * (1 - sandy);
        color.lerp(FAR_WOODS, woods * 0.85);
        color.lerp(FAR_BLUE, smoothstep(500, 2600, ring) * 0.7);
        vertices.add(x, height, y, normal, color, sandy, rocky);
      }
    }
    return groundMesh(vertices.geometry(gridIndices(gaps + 1, RINGS.length, true)), material);
  });
}

/** Vertices of the ground, with all that its material wants to know about them. */
class GroundVertices {
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;
  private readonly covers: Float32Array;
  private count = 0;

  constructor(room: number) {
    this.positions = new Float32Array(room * 3);
    this.normals = new Float32Array(room * 3);
    this.colors = new Float32Array(room * 3);
    this.covers = new Float32Array(room * 2);
  }

  /** `x` and `z` are the Three.js ones: `z` is the Simulation's `y`. */
  add(x: number, height: number, z: number, normal: THREE.Vector3, color: THREE.Color, sandy: number, rocky: number): void {
    const at = this.count * 3;
    this.positions.set([x, height, z], at);
    normal.toArray(this.normals, at);
    color.toArray(this.colors, at);
    this.covers.set([sandy, rocky], this.count * 2);
    this.count += 1;
  }

  geometry(indices: Uint32Array): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geometry.setAttribute('cover', new THREE.BufferAttribute(this.covers, 2));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    return geometry;
  }
}

/** Two triangles for each gap of a grid of vertices, facing up; `flipped` when its rows go the other way around. */
function gridIndices(columns: number, rows: number, flipped = false): Uint32Array {
  const indices = new Uint32Array((columns - 1) * (rows - 1) * 6);
  let index = 0;
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < columns - 1; i++) {
      const a = j * columns + i;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.set(flipped ? [a, b, c, b, d, c] : [a, c, b, b, c, d], index);
      index += 6;
    }
  }
  return indices;
}

function groundMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  // After what stands on it, which hides a good part of it.
  mesh.renderOrder = 10;
  return mesh;
}

/** The ground, lit like everything else, with painted strokes and with what the ground fields say lies on it. */
function landMaterial(look: GroundLook): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, look.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 cover;
        varying vec2 vGround;
        varying vec2 vCover;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGround = position.xz;
        vCover = cover;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${groundLookShader}
        varying vec2 vGround;
        varying vec2 vCover;`,
      )
      .replace(
        '#include <color_fragment>',
        `vec3 near = texture2D(uGroundDetail, vGround / 6.5).rgb;
        vec3 wide = texture2D(uGroundDetail, vGround.yx / 47.0).rgb;
        float blotch = texture2D(uGroundDetail, vGround / 330.0).g;
        float grassy = (1.0 - vCover.x) * (1.0 - vCover.y);

        vec3 ground = mix(vColor.rgb, grassTone(vColor.rgb, 0.5 * (wide.g + blotch) + (wide.r - 0.5) * 0.12), grassy);
        ground *= 1.0 + (mix(near.b, near.r, grassy) - 0.5) * 0.8 + (wide.r - 0.5) * 0.3;

        vec4 lying = groundFieldsAt(vGround);
        // Trodden earth, with ragged edges where the grass holds out.
        float ragged = near.r + near.b + wide.r - 1.5;
        float earthy = smoothstep(0.1, 0.42, lying.b + ragged * 0.22 * smoothstep(0.0, 0.12, lying.b));
        // Under the trees less light gets through, and little grows.
        ground = mix(ground, ground * vec3(0.42, 0.47, 0.44), smoothstep(0.05, 0.85, lying.a));
        ground = zoneTint(ground, lying.rg, ragged);
        // A Trail stays the colour of earth inside a Zone too.
        ground = mix(ground, earthTone(near.b, wide.g), earthy * 0.85 * (1.0 - vCover.x * 0.6));
        diffuseColor.rgb = ground;`,
      );
  };
  return material;
}
