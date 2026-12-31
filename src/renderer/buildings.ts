import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Building, BuildingType, WorldState } from '../simulation';
import { InstancedShape } from './instancedShape';
import type { LightNow } from './lighting';
import { SURFACE_METRES, paintSurfaces, surfaces } from './paintedTextures';
import type { Surface } from './paintedTextures';
import { BERRY_COLOR } from './plantShapes';
import { variation } from './random';
import { createSmoke } from './smoke';

/**
 * Buildings standing on their footprints: timber frames, plaster, and roofs of
 * tiles laid in courses. A Building Site has a shape of its own, which rises as
 * the work goes on and gives way to the Building's shape when it is finished.
 *
 * Every shape is put together from a few solids. They are drawn with
 * instancing: one draw call per solid, however many Buildings there are.
 */
export interface BuildingsLayer {
  readonly object: THREE.Object3D;
  /** Make the shapes match the Buildings in the state. */
  sync(state: WorldState): void;
}

/** The solids, each as large as 1 in every direction and with its middle at the origin. */
const solids = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  /** The triangle under a roof with two sides, and its ridge along x. */
  gable: () =>
    new THREE.ExtrudeGeometry(
      new THREE.Shape([new THREE.Vector2(-0.5, -0.5), new THREE.Vector2(0.5, -0.5), new THREE.Vector2(0, 0.5)]),
      { depth: 1, bevelEnabled: false },
    )
      .translate(0, 0, -0.5)
      .rotateY(Math.PI / 2),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  cone: () => new THREE.ConeGeometry(0.5, 1, 16),
  /** A cylinder lying along x. */
  log: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 7).rotateZ(Math.PI / 2),
  ball: () => new THREE.IcosahedronGeometry(0.5, 1),
};
type Solid = keyof typeof solids;
const solidNames = Object.keys(solids) as readonly Solid[];
/** The picture on these goes around them, instead of lying flat on each side. */
const roundSolids: readonly Solid[] = ['cylinder', 'cone'];

/**
 * One solid of a Building's shape. Lengths are in metres, along the width of
 * the Building (x), upwards from its floor (y) and along its depth (z).
 */
interface Part {
  readonly solid: Solid;
  readonly surface?: Surface;
  /** As 0xRRGGBB. */
  readonly color: number;
  readonly size: readonly [x: number, y: number, z: number];
  /** Where its middle is. */
  readonly at: readonly [x: number, y: number, z: number];
  /** How far it is turned about z, then about x, then about y, in radians. */
  readonly lean?: number;
  readonly tilt?: number;
  readonly turn?: number;
}

export function createBuildingsLayer(light: LightNow, seconds: { value: number }): BuildingsLayer {
  const object = new THREE.Group();
  const material = buildingMaterial(light);
  const shapes = new Map(
    solidNames.map((solid) => {
      const geometry = solids[solid]();
      const isRound = roundSolids.includes(solid) ? 1 : 0;
      const count = geometry.getAttribute('position').count;
      geometry.setAttribute('isRound', new THREE.BufferAttribute(new Float32Array(count).fill(isRound), 1));
      return [solid, new InstancedShape(object, geometry, material, { numbers: ['surface'] })];
    }),
  );
  const smoke = createSmoke(light, seconds);
  object.add(smoke.object);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();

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
      const chimneys: THREE.Vector3[] = [];
      for (const building of state.buildings) {
        // Simulation rotation turns from east (+x) towards south (+y, Three.js +z); Three.js turns the other way.
        const standing = new THREE.Matrix4()
          .makeRotationY(-building.rotation)
          .setPosition(building.x, floorHeight(building, state), building.y);
        for (const part of shapeOf(building)) partsOf.get(part.solid)!.push({ part, standing });
        if (building.type === 'home' && building.progress >= 1) {
          chimneys.push(new THREE.Vector3(...chimneyTop(building)).applyMatrix4(standing));
        }
      }
      for (const [solid, parts] of partsOf) {
        const shape = shapes.get(solid)!;
        const mesh = shape.drawn(parts.length);
        const surface = shape.numbers('surface');
        parts.forEach(({ part, standing }, index) => {
          rotation.setFromEuler(angles.set(part.tilt ?? 0, part.turn ?? 0, part.lean ?? 0));
          matrix.compose(position.set(...part.at), rotation, scale.set(...part.size)).premultiply(standing);
          mesh.setMatrixAt(index, matrix);
          mesh.setColorAt(index, color.setHex(part.color));
          surface.setX(index, surfaces.indexOf(part.surface ?? 'plain'));
        });
      }
      smoke.riseFrom(chimneys);
    },
  };
}

/** One material for every part: the surface is a layer of a texture, laid on in metres whatever the size of the part. */
function buildingMaterial(light: LightNow): THREE.Material {
  const material = new THREE.MeshLambertMaterial();
  const uniforms = { uSurfaces: { value: paintSurfaces() }, uDarkness: light.darkness };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float surface;
        attribute float isRound;
        varying vec2 vLaid;
        varying float vSurface;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSurface = surface;
        #ifdef USE_INSTANCING
          vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vec3 metres = position * size;
          vec3 facing = abs(normal);
          if (isRound > 0.5) vLaid = vec2(uv.x * 3.1416 * size.x, metres.y);
          else if (facing.y > facing.x && facing.y > facing.z) vLaid = metres.xz;
          else if (facing.x > facing.z) vLaid = metres.zy;
          else vLaid = metres.xy;
          // No two parts show the same piece of the picture.
          vLaid += fract(instanceMatrix[3].xz * 3.7);
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2DArray uSurfaces;
        uniform float uDarkness;
        varying vec2 vLaid;
        varying float vSurface;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float layer = floor(vSurface + 0.5);
        diffuseColor.rgb *= texture(uSurfaces, vec3(vLaid / ${SURFACE_METRES.toFixed(1)}, layer)).rgb;
        // Behind the windows a hearth is burning: it only shows when it gets dark.
        if (layer == ${surfaces.indexOf('glass').toFixed(1)}) totalEmissiveRadiance += vec3(1.0, 0.45, 0.12) * uDarkness * 1.6;`,
      );
  };
  return material;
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

const TIMBER = 0x7a5636;
const DARK_TIMBER = 0x5a3e28;
const PLANKS = 0x94704a;
const PLASTER = 0xd8c49c;
const STONE = 0x9a9184;
const DOOR = 0x5e3f26;
const PANE = 0x51606a;
const EARTH = 0x7d6247;
/** The roofs of a village are not all the same red. */
const ROOF_COLORS = [0xb06a40, 0xa65a3a, 0xb87a48, 0x9a543c] as const;

const roofColor = (building: Building) => ROOF_COLORS[Math.floor(variation(building.id, 5) * ROOF_COLORS.length)];

/** A box that fills the footprint from far below the floor up to a height. */
function groundwork({ width, depth }: Building, height: number, color: number, surface: Surface): Part {
  return { solid: 'box', surface, color, size: [width, height + FOUNDATION, depth], at: [0, (height - FOUNDATION) / 2, 0] };
}

/** A box, its middle at `at`, as wide, high and deep as `size`. */
function beam(size: Part['size'], at: Part['at'], color = TIMBER, more: Partial<Part> = {}): Part {
  return { solid: 'box', surface: 'planks', color, size, at, ...more };
}

const COURSE = 0.52;

/**
 * One side of a roof, in courses of tiles that overlap like the real ones. It
 * climbs from the eave, at height `eave` and `run` metres from the ridge, to
 * the ridge, `rise` metres higher. `side` is 1 for the front and -1 for the back.
 */
function roofSide(id: number, length: number, run: number, rise: number, eave: number, side: 1 | -1, color: number, surface: Surface = 'tiles'): Part[] {
  const slope = Math.hypot(run, rise);
  const steepness = Math.atan2(rise, run);
  const courses = Math.ceil(slope / COURSE);
  const step = slope / courses;
  return Array.from({ length: courses }, (_, course) => {
    const along = (course + 0.5) * step;
    const trait = course * 2 + (side > 0 ? 1 : 0) + 20;
    const tone = new THREE.Color(color).multiplyScalar(0.84 + 0.3 * variation(id, trait));
    return {
      solid: 'box',
      surface,
      color: tone.getHex(),
      size: [length + (variation(id, trait + 40) - 0.5) * 0.16, 0.13, step * 1.35],
      at: [(variation(id, trait + 80) - 0.5) * 0.08, eave + (along * rise) / slope + 0.06, side * (run - (along * run) / slope)],
      // Each course lies a little flatter than the roof, on the one below.
      tilt: steepness - 0.09,
      turn: side > 0 ? 0 : Math.PI,
    };
  });
}

/** A roof with two sides and its ridge along the width, reaching out over the walls. */
function gableRoof(building: Building, wallHeight: number, rise: number, overhang: number): Part[] {
  const { id, width, depth } = building;
  const color = roofColor(building);
  const run = depth / 2 + overhang;
  const length = width + overhang * 1.5;
  const eave = wallHeight - (overhang * rise) / (depth / 2);
  const ridge = wallHeight + rise;
  const fullRise = ridge - eave;
  const slope = Math.hypot(run, fullRise);
  return [
    { solid: 'gable', surface: 'planks', color: PLANKS, size: [width - 0.15, rise, depth - 0.1], at: [0, wallHeight + rise / 2 - 0.05, 0] },
    ...roofSide(id, length, run, fullRise, eave, 1, color),
    ...roofSide(id, length, run, fullRise, eave, -1, color),
    { solid: 'log', color: 0x85482f, size: [length + 0.1, 0.3, 0.3], at: [0, ridge + 0.1, 0] },
    // The boards along the edges of the roof at both ends.
    ...([1, -1] as const).flatMap((end) =>
      ([1, -1] as const).map((side) =>
        beam([0.12, 0.2, slope], [(end * (length - 0.1)) / 2, eave + fullRise / 2 - 0.06, (side * run) / 2], DARK_TIMBER, {
          tilt: Math.atan2(fullRise, run),
          turn: side > 0 ? 0 : Math.PI,
        }),
      ),
    ),
  ];
}

/** Posts at the corners of the walls and beams around them, from the footing to the roof. */
function timberFrame({ width, depth }: Building, footing: number, height: number): Part[] {
  const middle = footing + (height - footing) / 2;
  return [
    ...[-1, 1].flatMap((side) =>
      [-1, 1].map((end) => beam([0.28, height - footing, 0.28], [side * (width / 2 - 0.12), middle, end * (depth / 2 - 0.12)])),
    ),
    ...[-1, 1].flatMap((end) => [
      beam([width, 0.2, 0.2], [0, height - 0.1, end * (depth / 2 - 0.05)]),
      beam([width, 0.16, 0.18], [0, footing + 0.08, end * (depth / 2 - 0.05)]),
    ]),
    ...[-1, 1].flatMap((side) => [
      beam([0.2, 0.2, depth], [side * (width / 2 - 0.05), height - 0.1, 0]),
      beam([0.16, height - footing, 0.16], [side * (width / 2 - 0.04), middle, 0]),
      beam([0.1, 2, 0.14], [side * (width / 2 - 0.03), middle, -depth / 4], TIMBER, { tilt: 0.75 }),
    ]),
  ];
}

/** A door in the front wall, with its frame. */
function door(x: number, floor: number, z: number, width: number, height: number): Part[] {
  return [
    beam([width, height, 0.1], [x, floor + height / 2, z + 0.03], DOOR),
    beam([width + 0.35, 0.18, 0.2], [x, floor + height + 0.06, z + 0.05]),
    ...[-1, 1].map((side) => beam([0.15, height, 0.18], [x + side * (width / 2 + 0.07), floor + height / 2, z + 0.05])),
    { solid: 'box', surface: 'stone', color: STONE, size: [width + 0.4, 0.16, 0.5], at: [x, floor - 0.05, z + 0.25] },
  ];
}

/** A window with its shutters: in the front or the back wall, or with `isAtEnd` in one of the walls at the ends. */
function windowIn(x: number, y: number, z: number, isAtEnd = false): Part[] {
  const place = (across: number, up: number, out: number): Part['at'] =>
    isAtEnd ? [x + Math.sign(x) * out, y + up, z + across] : [x + across, y + up, z + Math.sign(z) * out];
  const box = (across: number, up: number, deep: number): Part['size'] => (isAtEnd ? [deep, up, across] : [across, up, deep]);
  return [
    { solid: 'box', surface: 'glass', color: PANE, size: box(0.62, 0.7, 0.06), at: place(0, 0, 0.03) },
    beam(box(0.07, 0.7, 0.1), place(0, 0, 0.04), DARK_TIMBER),
    ...[-1, 1].map((side) => beam(box(0.86, 0.11, 0.16), place(0, side * 0.4, 0.05), DARK_TIMBER)),
    ...[-1, 1].map((side) => beam(box(0.34, 0.8, 0.07), place(side * 0.53, 0, 0.06), 0x7d5a38)),
  ];
}

const CAMP_WALL_HEIGHT = 2.5;
const CAMP_ROOF_RISE = 2.7;

/** The Camp: a long hall of planks under a large roof, with a wide door and a banner. */
function campShape(camp: Building): Part[] {
  const { width, depth } = camp;
  const front = depth / 2;
  return [
    groundwork(camp, 0.35, STONE, 'stone'),
    beam([width - 0.2, CAMP_WALL_HEIGHT, depth - 0.2], [0, CAMP_WALL_HEIGHT / 2, 0], PLANKS),
    ...timberFrame(camp, 0.3, CAMP_WALL_HEIGHT),
    ...gableRoof(camp, CAMP_WALL_HEIGHT, CAMP_ROOF_RISE, 0.65),
    ...door(0, 0.3, front - 0.05, 1.9, 1.85),
    beam([0.06, 1.85, 0.14], [0, 1.22, front + 0.02], DARK_TIMBER),
    ...windowIn(-width * 0.33, 1.5, front - 0.08),
    ...windowIn(width * 0.33, 1.5, front - 0.08),
    ...windowIn(-width * 0.25, 1.5, -front + 0.08),
    ...windowIn(width * 0.25, 1.5, -front + 0.08),
    beam([0.14, 4.2, 0.14], [width / 2 + 0.25, CAMP_WALL_HEIGHT + 2.1, 0], DARK_TIMBER),
    { solid: 'box', color: 0xd9a22e, size: [0.05, 1.3, 0.95], at: [width / 2 + 0.25, CAMP_WALL_HEIGHT + 3.4, 0.55] },
    { solid: 'ball', color: 0xe2bd55, size: [0.26, 0.26, 0.26], at: [width / 2 + 0.25, CAMP_WALL_HEIGHT + 4.3, 0] },
  ];
}

const HOME_WALL_HEIGHT = 2.3;
const HOME_ROOF_RISE = 2.1;

/** Where the smoke of a Home comes out. The chimney is towards the one end or the other. */
function chimneyTop(home: Building): [x: number, y: number, z: number] {
  const end = variation(home.id, 6) < 0.5 ? -1 : 1;
  return [end * home.width * 0.27, HOME_WALL_HEIGHT + HOME_ROOF_RISE + 0.6, -home.depth * 0.2];
}

/** A Home: plaster between timbers on a stone footing, under a tiled roof with a chimney. */
function homeShape(home: Building): Part[] {
  const { id, width, depth } = home;
  const front = depth / 2;
  const [chimneyX, top, chimneyZ] = chimneyTop(home);
  const doorX = variation(id, 7) < 0.5 ? -width * 0.2 : width * 0.2;
  const chimneyHeight = 2.4;
  return [
    groundwork(home, 0.3, STONE, 'stone'),
    { solid: 'box', surface: 'plaster', color: PLASTER, size: [width - 0.2, HOME_WALL_HEIGHT, depth - 0.2], at: [0, HOME_WALL_HEIGHT / 2, 0] },
    ...timberFrame(home, 0.25, HOME_WALL_HEIGHT),
    ...gableRoof(home, HOME_WALL_HEIGHT, HOME_ROOF_RISE, 0.55),
    ...door(doorX, 0.25, front - 0.06, 0.95, 1.65),
    ...windowIn(-doorX * 1.25, 1.3, front - 0.09),
    ...windowIn(-width * 0.25, 1.3, -front + 0.09),
    ...windowIn(width * 0.25, 1.3, -front + 0.09),
    ...windowIn(width / 2 - 0.09, 1.3, depth * 0.24, true),
    ...windowIn(-width / 2 + 0.09, 1.3, depth * 0.24, true),
    { solid: 'box', surface: 'stone', color: STONE, size: [0.7, chimneyHeight, 0.7], at: [chimneyX, top - chimneyHeight / 2, chimneyZ] },
    { solid: 'box', surface: 'stone', color: 0x857c70, size: [0.86, 0.16, 0.86], at: [chimneyX, top - 0.08, chimneyZ] },
  ];
}

const HUT_FLOOR = 0.15;
const HUT_BACK_HEIGHT = 1.8;
const HUT_FRONT_HEIGHT = 3;
/** The pile beside a hut shows at most this many units of Wood. */
const MOST_LOGS_AT_HUT = 16;

/**
 * A woodcutter's hut: a shed of dark timber, closed at the back and open at the
 * front, under a roof of mossy boards that slopes one way. The Wood waiting
 * there lies piled inside.
 */
function woodcuttersHutShape(hut: Building): Part[] {
  const { id, width, depth, resources } = hut;
  const rise = HUT_FRONT_HEIGHT - HUT_BACK_HEIGHT;
  const overhang = 0.4;
  const steepness = rise / depth;
  return [
    groundwork(hut, HUT_FLOOR, EARTH, 'planks'),
    beam([width, HUT_BACK_HEIGHT, 0.18], [0, HUT_BACK_HEIGHT / 2, 0.1 - depth / 2], DARK_TIMBER),
    ...[-1, 1].flatMap((side): Part[] => [
      beam([0.18, HUT_BACK_HEIGHT, depth * 0.62], [side * (width / 2 - 0.1), HUT_BACK_HEIGHT / 2, -depth * 0.19], DARK_TIMBER),
      beam([0.26, HUT_FRONT_HEIGHT, 0.26], [side * (width / 2 - 0.13), HUT_FRONT_HEIGHT / 2, depth / 2 - 0.13]),
      beam([0.22, HUT_BACK_HEIGHT + 0.1, 0.22], [side * (width / 2 - 0.1), HUT_BACK_HEIGHT / 2, -depth / 2 + 0.1]),
      beam([0.13, 1.1, 0.13], [side * (width / 2 - 0.5), HUT_FRONT_HEIGHT - 0.45, depth / 2 - 0.13], TIMBER, { lean: side * -0.8 }),
    ]),
    beam([width + 0.3, 0.22, 0.24], [0, HUT_FRONT_HEIGHT - 0.05, depth / 2 - 0.13]),
    // The low edge is at the back, so this is the back side of a roof whose ridge is over the front.
    ...roofSide(
      id,
      width + 0.7,
      depth + overhang * 2,
      (depth + overhang * 2) * steepness,
      HUT_BACK_HEIGHT - overhang * steepness + 0.05,
      -1,
      0x7f7346,
      'planks',
    ).map((part): Part => ({ ...part, at: [part.at[0], part.at[1], part.at[2] + depth / 2 + overhang] })),
    // The block for splitting logs, with an axe in it.
    { solid: 'cylinder', surface: 'plain', color: 0x9b7a50, size: [0.6, 0.5, 0.6], at: [width * 0.32, HUT_FLOOR + 0.25, depth * 0.36] },
    beam([0.06, 0.8, 0.06], [width * 0.32 + 0.14, HUT_FLOOR + 0.8, depth * 0.36], TIMBER, { lean: -0.5 }),
    { solid: 'box', color: 0x8b9096, size: [0.3, 0.16, 0.05], at: [width * 0.32, HUT_FLOOR + 0.54, depth * 0.36] },
    ...logPile(Math.min(resources.wood, MOST_LOGS_AT_HUT), width * 0.6, HUT_FLOOR, -depth * 0.12),
  ];
}

const ROUND_WALL_HEIGHT = 2.7;
const ROUND_ROOF_HEIGHT = 2.6;
/** The table in front of a hut shows at most this many units of Berries. */
const MOST_BERRIES_AT_HUT = 24;
const BERRIES_PER_ROW = 8;

/**
 * A gatherer's hut: a small round tower of stone and plaster under a pointed
 * roof, at the back of its ground. The Berries waiting there lie on a table in
 * front.
 */
function gatherersHutShape(hut: Building): Part[] {
  const { id, width, depth, resources } = hut;
  const radius = Math.min(width, depth) * 0.36;
  const middle = radius - depth / 2 + 0.2;
  const tableZ = depth / 2 - 0.55;
  const spacing = (width * 0.6) / (BERRIES_PER_ROW - 1);
  const around = (radiusHere: number, height: number, y: number, color: number, surface: Surface): Part => ({
    solid: 'cylinder',
    surface,
    color,
    size: [radiusHere * 2, height, radiusHere * 2],
    at: [0, y + height / 2, middle],
  });
  const eave = radius + 0.55;
  const courses = 6;
  return [
    groundwork(hut, HUT_FLOOR, EARTH, 'planks'),
    around(radius + 0.08, 0.9, 0, STONE, 'stone'),
    around(radius, ROUND_WALL_HEIGHT, 0, PLASTER, 'plaster'),
    around(radius + 0.06, 0.18, 1.75, TIMBER, 'planks'),
    around(radius + 0.06, 0.18, ROUND_WALL_HEIGHT - 0.18, TIMBER, 'planks'),
    // Courses of tiles, each a cone that shows only at its hem, under the next one.
    ...Array.from({ length: courses }, (_, course): Part => {
      const share = course / courses;
      const hem = eave * (1 - share) + 0.07;
      const height = ROUND_ROOF_HEIGHT * (1 - share) + 0.08;
      return {
        solid: 'cone',
        surface: 'tiles',
        color: new THREE.Color(roofColor(hut)).multiplyScalar(0.84 + 0.3 * variation(id, course + 20)).getHex(),
        size: [hem * 2, height, hem * 2],
        at: [0, ROUND_WALL_HEIGHT - 0.3 + ROUND_ROOF_HEIGHT * share + height / 2, middle],
        turn: course * 0.35,
      };
    }),
    { solid: 'ball', color: 0x85482f, size: [0.3, 0.42, 0.3], at: [0, ROUND_WALL_HEIGHT - 0.2 + ROUND_ROOF_HEIGHT, middle] },
    ...door(0, HUT_FLOOR, middle + radius - 0.04, 0.85, 1.45),
    ...windowIn(radius - 0.02, 2.15, middle, true),
    ...windowIn(-radius + 0.02, 2.15, middle, true),
    beam([width * 0.72, 0.1, 0.9], [0, 0.72, tableZ], PLANKS),
    ...[-1, 1].map((side) => beam([0.14, 0.6, 0.7], [side * width * 0.3, 0.42, tableZ], DARK_TIMBER)),
    ...Array.from({ length: Math.min(resources.berries, MOST_BERRIES_AT_HUT) }, (_, index): Part => ({
      solid: 'ball',
      color: BERRY_COLOR,
      size: [0.27, 0.27, 0.27],
      at: [
        ((index % BERRIES_PER_ROW) - (BERRIES_PER_ROW - 1) / 2) * spacing,
        0.89,
        tableZ + (Math.floor(index / BERRIES_PER_ROW) - 1) * 0.25,
      ],
    })),
  ];
}

const LOG_RADIUS = 0.17;
const LOGS_PER_LAYER = 4;

/** A pile of logs, one per unit of Wood, on a floor at height `floor`. */
function logPile(count: number, logLength: number, floor: number, z: number): Part[] {
  return Array.from({ length: count }, (_, index) => ({
    solid: 'log',
    color: index % 3 === 0 ? 0x9a6f44 : 0x86592f,
    size: [logLength + (index % 2) * 0.12, LOG_RADIUS * 2, LOG_RADIUS * 2],
    at: [
      (index % 3) * 0.04,
      floor + LOG_RADIUS + Math.floor(index / LOGS_PER_LAYER) * LOG_RADIUS * 2,
      z + ((index % LOGS_PER_LAYER) - (LOGS_PER_LAYER - 1) / 2) * LOG_RADIUS * 2.1,
    ],
  }));
}

const POST_HEIGHT = HOME_WALL_HEIGHT + 0.4;
const NEW_WOOD = 0xc79f68;

/**
 * A Building Site, whatever is going to stand there: bare earth with a post at
 * each corner, the Wood delivered so far as a pile of logs, and walls that rise
 * between the posts as the work goes on, while the pile goes down.
 */
function siteShape(site: Building): Part[] {
  const { width, depth, progress, resources } = site;
  const parts = [groundwork(site, HUT_FLOOR, EARTH, 'plain')];
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      parts.push(beam([0.22, POST_HEIGHT, 0.22], [side * (width / 2 - 0.11), POST_HEIGHT / 2, end * (depth / 2 - 0.11)], NEW_WOOD));
    }
    parts.push(beam([width, 0.14, 0.14], [0, POST_HEIGHT - 0.1, side * (depth / 2 - 0.11)], NEW_WOOD));
  }
  const height = HOME_WALL_HEIGHT * progress;
  if (height > 0) {
    parts.push(beam([width - 0.2, height, depth - 0.2], [0, HUT_FLOOR + height / 2, 0], PLANKS));
  }
  // The pile lies on top of what is built so far.
  parts.push(...logPile(Math.ceil(resources.wood * (1 - progress)), Math.min(2.2, width * 0.6), HUT_FLOOR + height, 0));
  return parts;
}
