import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Building, BuildingType, WorldState } from '../simulation';
import { InstancedShape } from './instancedShape';

/**
 * Buildings as placeholder shapes standing on their footprints. A Building
 * Site has a shape of its own, which rises as the work goes on and gives way
 * to the Building's shape when it is finished.
 *
 * Every shape is put together from a few solids. They are drawn with
 * instancing: one draw call per solid, however many Buildings there are.
 */
export interface BuildingsLayer {
  readonly object: THREE.Object3D;
  /** Make the shapes match the Buildings in the state. */
  sync(state: WorldState): void;
}

/**
 * The solids, each as large as 1 in every direction and with its middle at the
 * origin. A cylinder and a cone have as many sides as their name says.
 */
const solids = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  /** A roof with four sides, over a square with its sides along x and z. */
  tent: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4),
  /** A roof with two sides, and its ridge along x. */
  gable: () =>
    new THREE.ExtrudeGeometry(
      new THREE.Shape([new THREE.Vector2(-0.5, -0.5), new THREE.Vector2(0.5, -0.5), new THREE.Vector2(0, 0.5)]),
      { depth: 1, bevelEnabled: false },
    )
      .translate(0, 0, -0.5)
      .rotateY(Math.PI / 2),
  cylinder10: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cone10: () => new THREE.ConeGeometry(0.5, 1, 10),
  /** A cylinder lying along x. */
  log6: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateZ(Math.PI / 2),
  ball: () => new THREE.IcosahedronGeometry(0.5, 0),
};
type Solid = keyof typeof solids;
const solidNames = Object.keys(solids) as readonly Solid[];

/**
 * One solid of a Building's shape. Lengths are in metres, along the width of
 * the Building (x), upwards from its floor (y) and along its depth (z).
 */
interface Part {
  readonly solid: Solid;
  /** As 0xRRGGBB. */
  readonly color: number;
  readonly size: readonly [x: number, y: number, z: number];
  /** Where its middle is. */
  readonly at: readonly [x: number, y: number, z: number];
  /** How far it is turned about x, in radians. */
  readonly tilt?: number;
}

export function createBuildingsLayer(): BuildingsLayer {
  const object = new THREE.Group();
  const shapes = new Map(solidNames.map((solid) => [solid, new InstancedShape(object, solids[solid]())]));

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const X_AXIS = new THREE.Vector3(1, 0, 0);

  /** What the shapes on screen depend on, for each Building one after another: see `hasChanged`. */
  const shown: number[] = [];

  /** Whether anything that shows on a Building is different from the time before, or there are more or fewer of them. */
  function hasChanged(buildings: readonly Building[]): boolean {
    let index = 0;
    let isDifferent = false;
    for (const { id, progress, resources } of buildings) {
      for (const value of [id, progress, resources.wood, resources.berries]) {
        if (shown[index] !== value) isDifferent = true;
        shown[index++] = value;
      }
    }
    if (shown.length !== index) isDifferent = true;
    shown.length = index;
    return isDifferent;
  }

  return {
    object,
    sync(state) {
      if (!hasChanged(state.buildings)) return;
      const partsOf = new Map(solidNames.map((solid) => [solid, [] as { part: Part; standing: THREE.Matrix4 }[]]));
      for (const building of state.buildings) {
        // Simulation rotation turns from east (+x) towards south (+y, Three.js +z); Three.js turns the other way.
        const standing = new THREE.Matrix4()
          .makeRotationY(-building.rotation)
          .setPosition(building.x, floorHeight(building, state), building.y);
        for (const part of shapeOf(building)) partsOf.get(part.solid)!.push({ part, standing });
      }
      for (const [solid, parts] of partsOf) {
        const mesh = shapes.get(solid)!.drawn(parts.length);
        parts.forEach(({ part, standing }, index) => {
          rotation.setFromAxisAngle(X_AXIS, part.tilt ?? 0);
          matrix.compose(position.set(...part.at), rotation, scale.set(...part.size)).premultiply(standing);
          mesh.setMatrixAt(index, matrix);
          mesh.setColorAt(index, color.setHex(part.color));
        });
      }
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

const finishedShapes: Record<BuildingType, (building: Building) => Part[]> = {
  camp: campShape,
  home: homeShape,
  woodcuttersHut: woodcuttersHutShape,
  gatherersHut: gatherersHutShape,
};

function shapeOf(building: Building): Part[] {
  return building.progress < 1 ? siteShape(building) : finishedShapes[building.type](building);
}

/** How far a shape goes on below its floor, so that no gap shows on a slope. */
const FOUNDATION = 3;

/** A box that fills the footprint from far below the floor up to a height. */
function groundwork({ width, depth }: Building, height: number, color: number): Part {
  return { solid: 'box', color, size: [width, height + FOUNDATION, depth], at: [0, (height - FOUNDATION) / 2, 0] };
}

/** The bare earth floor of a hut or a Building Site, a little above the ground. */
const EARTH_HEIGHT = 0.15;
const EARTH = 0x7d6247;

const CAMP_WALL_HEIGHT = 1.6;
const CAMP_ROOF_HEIGHT = 2.6;

/** The Camp: a large tent, as wide and deep as its footprint. */
function campShape(camp: Building): Part[] {
  return [
    groundwork(camp, CAMP_WALL_HEIGHT, 0xd9c9a3),
    {
      solid: 'tent',
      color: 0xa5532f,
      size: [camp.width * 1.12, CAMP_ROOF_HEIGHT, camp.depth * 1.12],
      at: [0, CAMP_WALL_HEIGHT + CAMP_ROOF_HEIGHT / 2, 0],
    },
  ];
}

const HOME_WALL_HEIGHT = 2.2;
const HOME_ROOF_HEIGHT = 2;
const HOME_WALLS = 0xb98d5e;
const DOOR = 0x5a3b22;

/** A Home: wooden walls under a thatched gable roof, with a door. */
function homeShape(home: Building): Part[] {
  const { width, depth } = home;
  return [
    groundwork(home, HOME_WALL_HEIGHT, HOME_WALLS),
    {
      solid: 'gable',
      color: 0xd9b64a,
      size: [width + 0.7, HOME_ROOF_HEIGHT, depth + 0.7],
      at: [0, HOME_WALL_HEIGHT + HOME_ROOF_HEIGHT / 2, 0],
    },
    { solid: 'box', color: DOOR, size: [1, 1.7, 0.1], at: [0, 0.85, depth / 2 + 0.05] },
  ];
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
function woodcuttersHutShape(hut: Building): Part[] {
  const { width, depth, resources } = hut;
  const rise = HUT_FRONT_HEIGHT - HUT_BACK_HEIGHT;
  return [
    groundwork(hut, EARTH_HEIGHT, EARTH),
    { solid: 'box', color: HUT_TIMBER, size: [width, HUT_BACK_HEIGHT, 0.2], at: [0, HUT_BACK_HEIGHT / 2, 0.1 - depth / 2] },
    ...[-1, 1].flatMap((side): Part[] => [
      {
        solid: 'box',
        color: HUT_TIMBER,
        size: [0.2, HUT_BACK_HEIGHT, depth * 0.6],
        at: [side * (width / 2 - 0.1), HUT_BACK_HEIGHT / 2, -depth * 0.2],
      },
      {
        solid: 'box',
        color: HUT_TIMBER,
        size: [0.24, HUT_FRONT_HEIGHT, 0.24],
        at: [side * (width / 2 - 0.12), HUT_FRONT_HEIGHT / 2, depth / 2 - 0.12],
      },
    ]),
    {
      solid: 'box',
      color: 0x4f7a4a,
      size: [width + 0.6, 0.18, Math.hypot(depth, rise) + 0.6],
      at: [0, (HUT_FRONT_HEIGHT + HUT_BACK_HEIGHT) / 2 + 0.1, 0],
      tilt: -Math.atan2(rise, depth),
    },
    ...logPile(Math.min(resources.wood, MOST_LOGS_AT_HUT), width * 0.6, EARTH_HEIGHT, depth * 0.15),
  ];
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
function gatherersHutShape(hut: Building): Part[] {
  const { width, depth, resources } = hut;
  const radius = Math.min(width, depth) * 0.36;
  const middle = radius - depth / 2 + 0.15;
  const tableZ = depth / 2 - 0.55;
  const spacing = (width * 0.6) / (BERRIES_PER_ROW - 1);
  return [
    groundwork(hut, EARTH_HEIGHT, EARTH),
    {
      solid: 'cylinder10',
      color: 0xe3d3a8,
      size: [radius * 2, ROUND_WALL_HEIGHT, radius * 2],
      at: [0, ROUND_WALL_HEIGHT / 2, middle],
    },
    {
      solid: 'cone10',
      color: 0xa8475f,
      size: [radius * 2 + 1, ROUND_ROOF_HEIGHT, radius * 2 + 1],
      at: [0, ROUND_WALL_HEIGHT + ROUND_ROOF_HEIGHT / 2 - 0.05, middle],
    },
    { solid: 'box', color: DOOR, size: [0.9, 1.5, 0.2], at: [0, 0.75, middle + radius - 0.05] },
    { solid: 'box', color: HUT_TIMBER, size: [width * 0.7, 0.6, 0.8], at: [0, 0.45, tableZ] },
    ...Array.from({ length: Math.min(resources.berries, MOST_BERRIES_AT_HUT) }, (_, index): Part => ({
      solid: 'ball',
      color: 0xd01f5a,
      size: [0.3, 0.3, 0.3],
      at: [
        ((index % BERRIES_PER_ROW) - (BERRIES_PER_ROW - 1) / 2) * spacing,
        0.88,
        tableZ + (Math.floor(index / BERRIES_PER_ROW) - 1) * 0.25,
      ],
    })),
  ];
}

const LOG_RADIUS = 0.16;
const LOGS_PER_LAYER = 4;

/** A pile of logs, one per unit of Wood, on a floor at height `floor`. */
function logPile(count: number, logLength: number, floor: number, z: number): Part[] {
  return Array.from({ length: count }, (_, index) => ({
    solid: 'log6',
    color: 0x8a5a33,
    size: [logLength, LOG_RADIUS * 2, LOG_RADIUS * 2],
    at: [
      0,
      floor + LOG_RADIUS + Math.floor(index / LOGS_PER_LAYER) * LOG_RADIUS * 2,
      z + ((index % LOGS_PER_LAYER) - (LOGS_PER_LAYER - 1) / 2) * LOG_RADIUS * 2.1,
    ],
  }));
}

const POST_HEIGHT = HOME_WALL_HEIGHT + 0.4;

/**
 * A Building Site, whatever is going to stand there: bare earth with a post at
 * each corner, the Wood delivered so far as a pile of logs, and walls that rise
 * between the posts as the work goes on, while the pile goes down.
 */
function siteShape(site: Building): Part[] {
  const { width, depth, progress, resources } = site;
  const parts = [groundwork(site, EARTH_HEIGHT, EARTH)];
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      parts.push({
        solid: 'box',
        color: 0xe0c48f,
        size: [0.22, POST_HEIGHT, 0.22],
        at: [side * (width / 2 - 0.11), POST_HEIGHT / 2, end * (depth / 2 - 0.11)],
      });
    }
  }
  const height = HOME_WALL_HEIGHT * progress;
  if (height > 0) {
    parts.push({ solid: 'box', color: HOME_WALLS, size: [width - 0.2, height, depth - 0.2], at: [0, EARTH_HEIGHT + height / 2, 0] });
  }
  // The pile lies on top of what is built so far.
  parts.push(...logPile(Math.ceil(resources.wood * (1 - progress)), Math.min(2.2, width * 0.6), EARTH_HEIGHT + height, 0));
  return parts;
}
