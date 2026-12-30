import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Building, BuildingType, WorldState } from '../simulation';

/**
 * Buildings as placeholder shapes, one shape per Building, standing on its
 * footprint. For now the only Building is the Camp.
 */
export interface BuildingsLayer {
  readonly object: THREE.Object3D;
  /** Make the shapes match the Buildings in the state. */
  sync(state: WorldState): void;
}

/** How far a shape goes on below the ground at its centre, so that no gap shows on a slope. */
const FOUNDATION = 3;

export function createBuildingsLayer(): BuildingsLayer {
  const object = new THREE.Group();
  /** The shape on screen for each Building, by Building id. */
  const drawn = new Map<number, THREE.Object3D>();

  return {
    object,
    sync(state) {
      const { terrain, buildings } = state;
      // Buildings do not move or change shape: only add the new ones and drop the ones that are gone.
      if (drawn.size === buildings.length && buildings.every((building) => drawn.has(building.id))) return;

      const standing = new Set<number>();
      for (const building of buildings) {
        standing.add(building.id);
        if (drawn.has(building.id)) continue;
        const shape = buildShape(building);
        shape.position.set(building.x, terrainHeightAt(terrain, building.x, building.y), building.y);
        // Simulation rotation turns from east (+x) towards south (+y, Three.js +z); Three.js turns the other way.
        shape.rotation.y = -building.rotation;
        object.add(shape);
        drawn.set(building.id, shape);
      }
      for (const [id, shape] of drawn) {
        if (standing.has(id)) continue;
        object.remove(shape);
        drawn.delete(id);
      }
    },
  };
}

const shapes: Record<BuildingType, (building: Building) => THREE.Object3D> = {
  camp: buildCampShape,
};

function buildShape(building: Building): THREE.Object3D {
  return shapes[building.type](building);
}

const CAMP_WALL_HEIGHT = 1.6;
const CAMP_ROOF_HEIGHT = 2.6;

/** The Camp: a large tent, as wide and deep as its footprint. */
function buildCampShape(camp: Building): THREE.Object3D {
  const shape = new THREE.Group();

  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(camp.width, CAMP_WALL_HEIGHT + FOUNDATION, camp.depth),
    material(0xd9c9a3),
  );
  walls.position.y = (CAMP_WALL_HEIGHT - FOUNDATION) / 2;
  shape.add(walls);

  // A four-sided cone, turned so its base is a square with sides along the walls, then stretched over them.
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, CAMP_ROOF_HEIGHT, 4).rotateY(Math.PI / 4), material(0xa5532f));
  roof.scale.set(camp.width * 1.12, 1, camp.depth * 1.12);
  roof.position.y = CAMP_WALL_HEIGHT + CAMP_ROOF_HEIGHT / 2;
  shape.add(roof);

  return shape;
}

function material(color: number): THREE.Material {
  return new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, flatShading: true });
}
