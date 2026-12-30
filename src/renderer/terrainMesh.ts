import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Terrain } from '../simulation';

/**
 * Distance between mesh vertices, in metres. The mesh is coarser than the
 * hidden grid: the ground has no detail finer than this, and the cells must
 * not show anyway.
 */
const VERTEX_SPACING = 2;

const LAKE_BED = new THREE.Color(0x4f5a45);
const SAND = new THREE.Color(0xc8b87c);
const LOW_GRASS = new THREE.Color(0x6c9a48);
const HIGH_GRASS = new THREE.Color(0x93a55c);
const ROCK = new THREE.Color(0x8c877b);

/** The ground as one smooth mesh, coloured by height and slope. Sim (x, y) maps to Three (x, z). */
export function buildTerrainMesh(terrain: Terrain): THREE.Mesh {
  const { size, waterLevel } = terrain;
  const side = Math.ceil(size / VERTEX_SPACING) + 1;

  const positions = new Float32Array(side * side * 3);
  let highest = -Infinity;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = Math.min(i * VERTEX_SPACING, size);
      const y = Math.min(j * VERTEX_SPACING, size);
      const height = terrainHeightAt(terrain, x, y);
      if (height > highest) highest = height;
      const vertex = (j * side + i) * 3;
      positions[vertex] = x;
      positions[vertex + 1] = height;
      positions[vertex + 2] = y;
    }
  }

  const indices = new Uint32Array((side - 1) * (side - 1) * 6);
  let index = 0;
  for (let j = 0; j < side - 1; j++) {
    for (let i = 0; i < side - 1; i++) {
      const a = j * side + i;
      const b = a + 1;
      const c = a + side;
      const d = c + 1;
      indices[index++] = a;
      indices[index++] = c;
      indices[index++] = b;
      indices[index++] = b;
      indices[index++] = c;
      indices[index++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const normals = geometry.getAttribute('normal');
  const colors = new Float32Array(side * side * 3);
  const color = new THREE.Color();
  for (let vertex = 0; vertex < side * side; vertex++) {
    const height = positions[vertex * 3 + 1];
    const aboveWater = height - waterLevel;
    const upness = normals.getY(vertex);

    color.copy(LOW_GRASS).lerp(HIGH_GRASS, smoothstep(0, highest - waterLevel, aboveWater));
    color.lerp(ROCK, smoothstep(0.93, 0.8, upness));
    color.lerp(SAND, smoothstep(1.2, 0.2, aboveWater));
    color.lerp(LAKE_BED, smoothstep(0, -3, aboveWater));
    colors[vertex * 3] = color.r;
    colors[vertex * 3 + 1] = color.g;
    colors[vertex * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  return new THREE.Mesh(geometry, material);
}

/** The water as one flat surface at the water level. */
export function buildWaterMesh(terrain: Terrain): THREE.Mesh {
  const { size, waterLevel } = terrain;
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color: 0x2f6f9f,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(size / 2, waterLevel, size / 2);
  return mesh;
}

/** 0 at `from`, 1 at `to`, smooth in between. `from` may be above `to`. */
function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}
