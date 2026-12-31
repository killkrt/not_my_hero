import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Terrain } from '../simulation';
import { hills, variation } from './random';

const TRIED = 2600;
/** Small enough to step over: nobody has to walk around a stone that the Simulation knows nothing about. */
const LARGEST = 0.42;

/** Small stones here and there on the ground, in little groups. Looks only. */
export function scatterStones(terrain: Terrain): THREE.Object3D {
  const { size, waterLevel } = terrain;
  const places: THREE.Matrix4[] = [];
  const turning = new THREE.Euler();
  const scaling = new THREE.Vector3();
  for (let id = 0; id < TRIED; id++) {
    const x = variation(id, 31) * size;
    const y = variation(id, 32) * size;
    const height = terrainHeightAt(terrain, x, y);
    if (height < waterLevel + 0.15 || hills(x / 38, y / 38, 2) < 0.12) continue;
    for (let stone = 0; stone < 3; stone++) {
      const trait = 40 + stone * 6;
      const sx = x + (variation(id, trait) - 0.5) * 2.2;
      const sy = y + (variation(id, trait + 1) - 0.5) * 2.2;
      const radius = LARGEST * (0.35 + 0.65 * variation(id, trait + 2) ** 2);
      places.push(
        new THREE.Matrix4()
          .makeRotationFromEuler(turning.set(0, variation(id, trait + 3) * 6.28, (variation(id, trait + 4) - 0.5) * 0.5))
          .scale(scaling.set(radius * 1.3, radius * 0.8, radius))
          .setPosition(sx, terrainHeightAt(terrain, sx, sy) + radius * 0.2, sy),
      );
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0x8f8a7c, flatShading: true }),
    places.length,
  );
  places.forEach((place, index) => mesh.setMatrixAt(index, place));
  mesh.receiveShadow = true;
  return mesh;
}
