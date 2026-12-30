import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Building, BuildingType, WorldState } from '../simulation';

/**
 * Buildings as placeholder shapes, one shape per Building, standing on its
 * footprint. A Building Site has a shape of its own, which rises as the work
 * goes on and gives way to the Building's shape when it is finished.
 */
export interface BuildingsLayer {
  readonly object: THREE.Object3D;
  /** Make the shapes match the Buildings in the state. */
  sync(state: WorldState): void;
}

/** How far a shape goes on below its floor, so that no gap shows on a slope. */
const FOUNDATION = 3;

/** The shape on screen for one Building. */
interface DrawnBuilding {
  readonly object: THREE.Object3D;
  /** Make the shape show what changes: the Wood a Building holds, the progress of a Building Site. */
  readonly update?: (building: Building) => void;
}

export function createBuildingsLayer(): BuildingsLayer {
  const object = new THREE.Group();
  /** The shape on screen for each Building, by Building id. */
  const drawn = new Map<number, DrawnBuilding>();
  /** The ids of the Buildings drawn as Building Sites. */
  const drawnAsSite = new Set<number>();

  function draw(building: Building, state: WorldState): DrawnBuilding {
    const isSite = building.progress < 1;
    const shape = isSite ? buildSiteShape(building) : shapes[building.type](building);
    if (isSite) drawnAsSite.add(building.id);
    shape.object.position.set(building.x, floorHeight(building, state), building.y);
    // Simulation rotation turns from east (+x) towards south (+y, Three.js +z); Three.js turns the other way.
    shape.object.rotation.y = -building.rotation;
    object.add(shape.object);
    drawn.set(building.id, shape);
    return shape;
  }

  function erase(id: number, shape: DrawnBuilding): void {
    object.remove(shape.object);
    shape.object.traverse((part) => {
      if (part instanceof THREE.Mesh) part.geometry.dispose();
    });
    drawn.delete(id);
    drawnAsSite.delete(id);
  }

  return {
    object,
    sync(state) {
      const { buildings } = state;
      for (const building of buildings) {
        let shape = drawn.get(building.id);
        // A finished Building Site makes room for the Building itself.
        if (shape && building.progress === 1 && drawnAsSite.has(building.id)) {
          erase(building.id, shape);
          shape = undefined;
        }
        shape ??= draw(building, state);
        shape.update?.(building);
      }
      if (drawn.size === buildings.length) return;
      const standing = new Set(buildings.map((building) => building.id));
      for (const [id, shape] of drawn) if (!standing.has(id)) erase(id, shape);
    },
  };
}

/** The floor is level with the highest ground under the centre and the corners, so that no slope sticks out of it. */
function floorHeight({ x, y, width, depth, rotation }: Building, { terrain }: WorldState): number {
  let highest = terrainHeightAt(terrain, x, y);
  for (const along of [-width / 2, width / 2]) {
    for (const across of [-depth / 2, depth / 2]) {
      const cornerX = x + along * Math.cos(rotation) - across * Math.sin(rotation);
      const cornerY = y + along * Math.sin(rotation) + across * Math.cos(rotation);
      highest = Math.max(highest, terrainHeightAt(terrain, cornerX, cornerY));
    }
  }
  return highest;
}

const shapes: Record<BuildingType, (building: Building) => DrawnBuilding> = {
  camp: (camp) => ({ object: buildCampShape(camp) }),
  home: (home) => ({ object: buildHomeShape(home) }),
  woodcuttersHut: buildWoodcuttersHutShape,
  gatherersHut: buildGatherersHutShape,
};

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

const HOME_WALL_HEIGHT = 2.2;
const HOME_ROOF_HEIGHT = 2;
const HOME_WALLS = 0xb98d5e;

/** A Home: wooden walls under a thatched gable roof, with a door. */
function buildHomeShape({ width, depth }: Building): THREE.Object3D {
  const shape = new THREE.Group();
  shape.add(block(width, HOME_WALL_HEIGHT + FOUNDATION, depth, HOME_WALLS, (HOME_WALL_HEIGHT - FOUNDATION) / 2));

  // The gable, as a triangle across the depth, drawn out along the width.
  const eaves = depth / 2 + 0.35;
  const gable = new THREE.Shape([
    new THREE.Vector2(-eaves, 0),
    new THREE.Vector2(eaves, 0),
    new THREE.Vector2(0, HOME_ROOF_HEIGHT),
  ]);
  const roofLength = width + 0.7;
  const roof = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gable, { depth: roofLength, bevelEnabled: false }).translate(0, 0, -roofLength / 2).rotateY(Math.PI / 2),
    material(0xd9b64a),
  );
  roof.position.y = HOME_WALL_HEIGHT;
  shape.add(roof);

  const door = block(1, 1.7, 0.1, 0x5a3b22, 0.85);
  door.position.z = depth / 2 + 0.05;
  shape.add(door);
  return shape;
}

const HUT_BACK_HEIGHT = 1.7;
const HUT_FRONT_HEIGHT = 2.9;
const HUT_TIMBER = 0x6f4e37;
/** The pile beside a hut shows at most this many units of Wood. */
const MOST_LOGS_AT_HUT = 16;

/**
 * A woodcutter's hut: a shed of dark timber, closed at the back and open at the
 * front, under a green roof that slopes one way. The Wood waiting there lies
 * piled inside.
 */
function buildWoodcuttersHutShape({ width, depth }: Building): DrawnBuilding {
  const object = new THREE.Group();
  object.add(block(width, FOUNDATION + 0.15, depth, 0x7d6247, (0.15 - FOUNDATION) / 2));

  const back = block(width, HUT_BACK_HEIGHT, 0.2, HUT_TIMBER, HUT_BACK_HEIGHT / 2);
  back.position.z = 0.1 - depth / 2;
  object.add(back);
  for (const side of [-1, 1]) {
    const wall = block(0.2, HUT_BACK_HEIGHT, depth * 0.6, HUT_TIMBER, HUT_BACK_HEIGHT / 2);
    wall.position.set(side * (width / 2 - 0.1), HUT_BACK_HEIGHT / 2, -depth * 0.2);
    const post = block(0.24, HUT_FRONT_HEIGHT, 0.24, HUT_TIMBER, HUT_FRONT_HEIGHT / 2);
    post.position.x = side * (width / 2 - 0.12);
    post.position.z = depth / 2 - 0.12;
    object.add(wall, post);
  }

  const rise = HUT_FRONT_HEIGHT - HUT_BACK_HEIGHT;
  const roof = block(width + 0.6, 0.18, Math.hypot(depth, rise) + 0.6, 0x4f7a4a, (HUT_FRONT_HEIGHT + HUT_BACK_HEIGHT) / 2 + 0.1);
  roof.rotation.x = -Math.atan2(rise, depth);
  object.add(roof);

  const pile = new LogPile(MOST_LOGS_AT_HUT, width * 0.6);
  pile.object.position.z = depth * 0.15;
  object.add(pile.object);
  return { object, update: (hut) => pile.show(hut.resources.wood, 0.15) };
}

const ROUND_WALL_HEIGHT = 1.9;
const ROUND_ROOF_HEIGHT = 2.3;
/** The table in front of a hut shows at most this many units of Berries. */
const MOST_BERRIES_AT_HUT = 24;
const BERRIES_PER_ROW = 8;

/**
 * A gatherer's hut: a round hut of pale wattle under a pointed red roof, at the
 * back of its ground. The Berries waiting there lie on a table in front.
 */
function buildGatherersHutShape({ width, depth }: Building): DrawnBuilding {
  const object = new THREE.Group();
  object.add(block(width, FOUNDATION + 0.15, depth, 0x7d6247, (0.15 - FOUNDATION) / 2));

  const radius = Math.min(width, depth) * 0.36;
  const middle = radius - depth / 2 + 0.15;
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, ROUND_WALL_HEIGHT, 10), material(0xe3d3a8));
  walls.position.set(0, ROUND_WALL_HEIGHT / 2, middle);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(radius + 0.5, ROUND_ROOF_HEIGHT, 10), material(0xa8475f));
  roof.position.set(0, ROUND_WALL_HEIGHT + ROUND_ROOF_HEIGHT / 2 - 0.05, middle);
  const door = block(0.9, 1.5, 0.2, 0x5a3b22, 0.75);
  door.position.z = middle + radius - 0.05;
  object.add(walls, roof, door);

  const tableZ = depth / 2 - 0.55;
  const table = block(width * 0.7, 0.6, 0.8, HUT_TIMBER, 0.45);
  table.position.z = tableZ;
  object.add(table);
  const spacing = (width * 0.6) / (BERRIES_PER_ROW - 1);
  const berries = Array.from({ length: MOST_BERRIES_AT_HUT }, (_, index) => {
    const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), material(0xd01f5a));
    berry.position.set(
      ((index % BERRIES_PER_ROW) - (BERRIES_PER_ROW - 1) / 2) * spacing,
      0.88,
      tableZ + (Math.floor(index / BERRIES_PER_ROW) - 1) * 0.25,
    );
    object.add(berry);
    return berry;
  });
  return {
    object,
    update: (hut) => berries.forEach((berry, index) => (berry.visible = index < hut.resources.berries)),
  };
}

const LOG_RADIUS = 0.16;
const LOGS_PER_LAYER = 4;

/** A pile of logs, one per unit of Wood. */
class LogPile {
  readonly object = new THREE.Group();
  private readonly logs: THREE.Mesh[] = [];

  constructor(mostLogs: number, logLength: number) {
    for (let index = 0; index < mostLogs; index++) {
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(LOG_RADIUS, LOG_RADIUS, logLength, 6).rotateZ(Math.PI / 2),
        material(0x8a5a33),
      );
      log.position.z = ((index % LOGS_PER_LAYER) - (LOGS_PER_LAYER - 1) / 2) * LOG_RADIUS * 2.1;
      this.logs.push(log);
      this.object.add(log);
    }
  }

  /** Show this many logs, piled up from a height of `floor`. */
  show(count: number, floor: number): void {
    this.logs.forEach((log, index) => {
      log.visible = index < count;
      log.position.y = floor + LOG_RADIUS + Math.floor(index / LOGS_PER_LAYER) * LOG_RADIUS * 2;
    });
  }
}

const POST_HEIGHT = HOME_WALL_HEIGHT + 0.4;

/**
 * A Building Site, whatever is going to stand there: bare earth with a post at
 * each corner, the Wood delivered so far as a pile of logs, and walls that rise
 * between the posts as the work goes on, while the pile goes down.
 */
function buildSiteShape({ width, depth, woodCost }: Building): DrawnBuilding {
  const object = new THREE.Group();
  object.add(block(width, FOUNDATION + 0.15, depth, 0x7d6247, (0.15 - FOUNDATION) / 2));
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const post = block(0.22, POST_HEIGHT, 0.22, 0xe0c48f, POST_HEIGHT / 2);
      post.position.x = side * (width / 2 - 0.11);
      post.position.z = end * (depth / 2 - 0.11);
      object.add(post);
    }
  }

  const walls = block(width - 0.2, 1, depth - 0.2, HOME_WALLS, 0);
  object.add(walls);

  const pile = new LogPile(woodCost, Math.min(2.2, width * 0.6));
  object.add(pile.object);

  return {
    object,
    update(site) {
      const height = HOME_WALL_HEIGHT * site.progress;
      walls.visible = height > 0;
      walls.scale.y = Math.max(height, 0.01);
      walls.position.y = 0.15 + height / 2;
      // The pile lies on top of what is built so far.
      pile.show(Math.ceil(site.resources.wood * (1 - site.progress)), 0.15 + height);
    },
  };
}

/** A box with its middle at height `y`. */
function block(width: number, height: number, depth: number, color: number, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color));
  mesh.position.y = y;
  return mesh;
}

const materials = new Map<number, THREE.Material>();

/** One material per colour, shared by all the shapes. */
function material(color: number): THREE.Material {
  let shared = materials.get(color);
  if (!shared) {
    shared = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, flatShading: true });
    materials.set(color, shared);
  }
  return shared;
}
