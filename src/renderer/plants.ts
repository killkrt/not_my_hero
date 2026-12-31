import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { BerryBush, Terrain, Tree, WorldState } from '../simulation';
import { FIELD_COUNT, SHADE_FIELD } from './groundFields';
import type { GroundFields } from './groundFields';
import { InstancedShape } from './instancedShape';
import { BERRY_COLOR, BUSH_FLATNESS, BUSH_MIDDLE, BUSH_RADIUS, berryBush, broadleafTree, createPlantMaterial, firTree } from './plantShapes';
import { hills, smoothstep, variation } from './random';
import type { Land } from './terrainMesh';

/**
 * Trees and berry bushes, drawn with instancing: one draw call per shape,
 * however many plants there are. Trees close to the eye are drawn in full
 * detail and cast shadows; the others are plain. Those out of sight are left out.
 */
export interface PlantsLayer {
  readonly object: THREE.Object3D;
  /**
   * Make the shapes match the trees and berry bushes in the state, as seen
   * by the camera. `stepProgress` is how far the world is into its next step,
   * from 0 to 1.
   */
  sync(state: WorldState, stepProgress: number, camera: THREE.PerspectiveCamera): void;
}

/** A tree that is gone from the state is seen falling over for this many steps. Looks only. */
const STEPS_TO_FALL = 14;
/** A bush shows one berry shape per unit of Berries on it, up to this many. */
const MOST_BERRIES_SHOWN = 24;
/** Trees at most this far from the eye are drawn in full detail, in metres; no more than this many of them. */
const NEAR = 150;
const MOST_NEAR_TREES = 900;
/** The shadow of a tree this far out of sight can still be seen, in metres. */
const SHADOW_MARGIN = 18;
/** Room around a tree that its shape can take, in metres from its middle. */
const TREE_RADIUS = 7;

type Species = 'fir' | 'broadleaf';
const speciesNames: readonly Species[] = ['fir', 'broadleaf'];

/** What a tree looks like: decided once, when it is first seen, so that it comes back the same after it was felled. */
interface TreeLook {
  readonly species: Species;
  readonly color: THREE.Color;
}

const FIR_COLORS = [new THREE.Color(0x4d6b3c), new THREE.Color(0x3c5c42)] as const;
const LEAF_COLORS = [new THREE.Color(0x5c7a2c), new THREE.Color(0x7c9234)] as const;
const GOLDEN_COLORS = [new THREE.Color(0xb79a2c), new THREE.Color(0xd0a838)] as const;

/** Full bushes are deep green with a hint of red, so that they stand out from afar; empty ones are a dull yellow-green. */
const FULL_BUSH = new THREE.Color(0x4a5a30);
const EMPTY_BUSH = new THREE.Color(0x8d8c4a);

export function createPlantsLayer(terrain: Terrain, land: Land, fields: GroundFields, seconds: { value: number }): PlantsLayer {
  const object = new THREE.Group();
  const material = createPlantMaterial(seconds);

  const treeShapes = Object.fromEntries(
    speciesNames.map((species) => {
      const [near, far] = [true, false].map(species === 'fir' ? firTree : broadleafTree);
      return [
        species,
        {
          near: new InstancedShape(object, near, material),
          far: new InstancedShape(object, far, material, { castShadow: false }),
          falling: new InstancedShape(object, near, material),
          farGeometry: far,
        },
      ];
    }),
  ) as Record<Species, { near: InstancedShape; far: InstancedShape; falling: InstancedShape; farGeometry: THREE.BufferGeometry }>;
  object.add(...treesBeyondTheMap(terrain, land, material, (species) => treeShapes[species].farGeometry));

  const bushes = new InstancedShape(object, berryBush(), material);
  const berries = new InstancedShape(
    object,
    new THREE.IcosahedronGeometry(0.12, 0),
    new THREE.MeshLambertMaterial({ color: BERRY_COLOR }),
    { castShadow: false },
  );

  const looks = new Map<number, TreeLook>();
  /** How many trees stand in each square of ground this wide, in metres. */
  const crowds = new Map<number, number>();
  const CROWD_WIDTH = 12;
  const crowdOf = ({ x, y }: Tree) => Math.floor(y / CROWD_WIDTH) * 1000 + Math.floor(x / CROWD_WIDTH);

  function lookOf(tree: Tree): TreeLook {
    let look = looks.get(tree.id);
    if (!look) {
      // Firs fill the middle of the woods; broad-leaved trees grow at the rim and on their own.
      const thick = smoothstep(1, 6, crowds.get(crowdOf(tree)) ?? 0);
      look = lookAt(tree.x, tree.y, tree.id, thick);
      looks.set(tree.id, look);
    }
    return look;
  }

  const matrix = new THREE.Matrix4();
  const placeTree = (tree: Tree, tilt = 0): THREE.Matrix4 =>
    standing(tree.x, terrainHeightAt(terrain, tree.x, tree.y), tree.y, treeSize(tree.id), variation(tree.id, 1) * Math.PI * 2, matrix, tilt);

  // Where every tree stands, worked out only when the state's trees change, one after another.
  let matrices = new Float32Array(0);
  let colors = new Float32Array(0);
  let species = new Uint8Array(0);
  /** How far each tree in sight is from the eye, squared. */
  let distances = new Float32Array(0);

  // What is on screen now. Every change of the trees gives the state another list of them, also when one goes as another comes back.
  let drawnTrees: WorldState['trees'] | null = null;
  /** The trees felled a moment ago, and the step they were first missed at. */
  let falling: { readonly tree: Tree; readonly since: number }[] = [];
  // The list of the bushes is replaced in the same way, each time the Berries on one of them change.
  let drawnBushes: WorldState['berryBushes'] | null = null;

  function takeIn(trees: readonly Tree[]): void {
    if (looks.size === 0) for (const tree of trees) crowds.set(crowdOf(tree), (crowds.get(crowdOf(tree)) ?? 0) + 1);
    if (species.length < trees.length) {
      matrices = new Float32Array(trees.length * 16);
      colors = new Float32Array(trees.length * 3);
      species = new Uint8Array(trees.length);
      distances = new Float32Array(trees.length);
    }
    trees.forEach((tree, index) => {
      placeTree(tree).toArray(matrices, index * 16);
      const look = lookOf(tree);
      look.color.toArray(colors, index * 3);
      species[index] = speciesNames.indexOf(look.species);
    });
  }

  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  /** For each species, the trees to draw near and far, by their place in the list. */
  const chosen = speciesNames.map(() => ({ near: [] as number[], far: [] as number[] }));

  /** Sort the trees in sight into near and far ones, as seen from the camera, and draw them. */
  function showTrees(count: number, camera: THREE.PerspectiveCamera): void {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    for (const lists of chosen) lists.near.length = lists.far.length = 0;
    let nearCount = 0;
    const eye = camera.position;
    for (let index = 0; index < count; index++) {
      const at = index * 16 + 12;
      const dx = matrices[at] - eye.x;
      const dy = matrices[at + 1] - eye.y;
      const dz = matrices[at + 2] - eye.z;
      distances[index] = dx * dx + dy * dy + dz * dz;
      const isNear = distances[index] < NEAR * NEAR && nearCount < MOST_NEAR_TREES;
      sphere.center.set(matrices[at], matrices[at + 1] + 4, matrices[at + 2]);
      sphere.radius = TREE_RADIUS + (isNear ? SHADOW_MARGIN : 0);
      if (!frustum.intersectsSphere(sphere)) continue;
      if (isNear) nearCount += 1;
      chosen[species[index]][isNear ? 'near' : 'far'].push(index);
    }
    speciesNames.forEach((name, speciesIndex) => {
      for (const distance of ['near', 'far'] as const) {
        const list = chosen[speciesIndex][distance];
        // The nearest first: they hide much of the others, which then cost next to nothing.
        if (distance === 'near') list.sort((a, b) => distances[a] - distances[b]);
        const mesh = treeShapes[name][distance].drawn(list.length);
        const toMatrices = mesh.instanceMatrix.array;
        const toColors = mesh.instanceColor!.array;
        for (let place = 0; place < list.length; place++) {
          const from = list[place];
          for (let k = 0; k < 16; k++) toMatrices[place * 16 + k] = matrices[from * 16 + k];
          for (let k = 0; k < 3; k++) toColors[place * 3 + k] = colors[from * 3 + k];
        }
      }
    });
  }

  function showFalling(step: number, stepProgress: number): void {
    falling = falling.filter(({ since }) => step - since < STEPS_TO_FALL);
    for (const name of speciesNames) {
      const those = falling.filter(({ tree }) => lookOf(tree).species === name);
      const mesh = treeShapes[name].falling.drawn(those.length);
      those.forEach(({ tree, since }, index) => {
        const fallen = Math.min((step - since + stepProgress) / STEPS_TO_FALL, 1);
        // Slowly at first, then faster and faster, each tree its own way.
        mesh.setMatrixAt(index, placeTree(tree, (fallen * fallen * Math.PI) / 2));
        mesh.setColorAt(index, lookOf(tree).color);
      });
    }
  }

  function showBushes(all: readonly BerryBush[]): void {
    const sizeOf = (bush: BerryBush) => (0.85 + 0.35 * variation(bush.id)) * (bush.berries > 0 ? 1 : 0.8);
    const mesh = bushes.drawn(all.length);
    const color = new THREE.Color();
    let berryCount = 0;
    all.forEach((bush, index) => {
      const height = terrainHeightAt(terrain, bush.x, bush.y);
      mesh.setMatrixAt(index, standing(bush.x, height, bush.y, sizeOf(bush), variation(bush.id, 1) * Math.PI * 2, matrix));
      mesh.setColorAt(index, color.copy(bush.berries > 0 ? FULL_BUSH : EMPTY_BUSH));
      berryCount += Math.min(bush.berries, MOST_BERRIES_SHOWN);
    });
    const berryMesh = berries.drawn(berryCount);
    let berry = 0;
    for (const bush of all) {
      const size = sizeOf(bush);
      const height = terrainHeightAt(terrain, bush.x, bush.y);
      const count = Math.min(bush.berries, MOST_BERRIES_SHOWN);
      for (let index = 0; index < count; index++) {
        // All around the bush, from the top down to about half its height.
        const up = 0.95 - (0.85 * index) / MOST_BERRIES_SHOWN;
        const out = Math.sqrt(1 - up * up) * BUSH_RADIUS * size * 1.12;
        matrix.makeScale(size * 1.25, size * 1.25, size * 1.25).setPosition(
          bush.x + out * Math.cos(index * GOLDEN_ANGLE),
          height + (BUSH_MIDDLE + up * BUSH_RADIUS * BUSH_FLATNESS * 1.12) * size,
          bush.y + out * Math.sin(index * GOLDEN_ANGLE),
        );
        berryMesh.setMatrixAt(berry++, matrix);
      }
    }
  }

  /** Darken the ground under the trees and bushes. */
  function castShade(trees: readonly Tree[], all: readonly BerryBush[]): void {
    const { texels } = fields;
    const { size } = terrain;
    for (let index = SHADE_FIELD; index < texels.length; index += FIELD_COUNT) texels[index] = 0;
    const shade = (x: number, y: number, radius: number, strength: number) => {
      for (let cy = Math.max(Math.floor(y - radius), 0); cy <= Math.min(y + radius, size - 1); cy++) {
        for (let cx = Math.max(Math.floor(x - radius), 0); cx <= Math.min(x + radius, size - 1); cx++) {
          const dx = cx + 0.5 - x;
          const dy = cy + 0.5 - y;
          const share = 1 - (dx * dx + dy * dy) / (radius * radius);
          if (share <= 0) continue;
          const index = (cy * size + cx) * FIELD_COUNT + SHADE_FIELD;
          texels[index] = Math.min(texels[index] + strength * share, 255);
        }
      }
    };
    for (const tree of trees) shade(tree.x, tree.y, 3.2, 135);
    for (const bush of all) shade(bush.x, bush.y, 1.8, 150);
    fields.changed();
  }

  return {
    object,
    sync(state, stepProgress, camera) {
      const { trees, berryBushes } = state;
      if (trees !== drawnTrees) {
        if (drawnTrees) {
          const standingNow = new Set(trees);
          for (const tree of drawnTrees) if (!standingNow.has(tree)) falling.push({ tree, since: state.step });
        }
        takeIn(trees);
        castShade(trees, berryBushes);
        drawnTrees = trees;
      }
      showTrees(trees.length, camera);
      if (falling.length > 0) showFalling(state.step, stepProgress);
      if (berryBushes !== drawnBushes) {
        showBushes(berryBushes);
        drawnBushes = berryBushes;
      }
    },
  };
}

/** Turning by this much from one berry to the next, in radians, spreads them evenly all around a bush. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const treeSize = (id: number) => 0.8 + 0.6 * variation(id);

/** The look of a tree at a place. `thick` is 1 in the middle of a wood and 0 for a tree on its own. */
function lookAt(x: number, y: number, id: number, thick: number): TreeLook {
  const mix = thick * 0.85 + hills(x / 60, y / 60, 2) * 0.5;
  const species: Species = variation(id, 2) < mix ? 'fir' : 'broadleaf';
  const isGolden = species === 'broadleaf' && variation(id, 3) < 0.3;
  const [from, to] = species === 'fir' ? FIR_COLORS : isGolden ? GOLDEN_COLORS : LEAF_COLORS;
  const color = new THREE.Color().lerpColors(from, to, variation(id, 4));
  return { species, color: color.multiplyScalar(0.85 + 0.3 * variation(id, 5)) };
}

const turning = new THREE.Euler(0, 0, 0, 'YXZ');
const scaling = new THREE.Vector3();

/** Where a plant stands, how large it is, how it is turned, and how far it leans over, in radians. */
function standing(x: number, height: number, z: number, size: number, turn: number, into: THREE.Matrix4, tilt = 0): THREE.Matrix4 {
  return into.makeRotationFromEuler(turning.set(tilt, turn, 0)).scale(scaling.setScalar(size)).setPosition(x, height, z);
}

/** How many trees are tried on the land beyond the map, and how far from its edge they go, in metres. */
const TREES_BEYOND = 5200;
const BEYOND = 620;

/** Woods on the land beyond the map, which nobody can reach: they never change. */
function treesBeyondTheMap(
  terrain: Terrain,
  land: Land,
  material: THREE.Material,
  shapeOf: (species: Species) => THREE.BufferGeometry,
): THREE.Object3D[] {
  const { size, waterLevel } = terrain;
  // One group of trees for each side of the map, so that those behind the eye are left out.
  const groups = new Map<string, { species: Species; matrix: THREE.Matrix4; color: THREE.Color }[]>();
  for (let id = 0; id < TREES_BEYOND; id++) {
    const x = -BEYOND + variation(id, 11) * (size + 2 * BEYOND);
    const y = -BEYOND + variation(id, 12) * (size + 2 * BEYOND);
    if (x > -3 && y > -3 && x < size + 3 && y < size + 3) continue;
    const wood = hills(x / 130 + 3, y / 130, 2);
    if (wood < 0.08 && variation(id, 13) > 0.07) continue;
    const height = land.heightAt(x, y);
    if (height < waterLevel + 0.6) continue;
    const { species, color } = lookAt(x, y, id, smoothstep(0.08, 0.3, wood));
    const side = y < 0 ? 'north' : y > size ? 'south' : x < 0 ? 'west' : 'east';
    const key = `${side} ${species}`;
    if (!groups.has(key)) groups.set(key, []);
    const matrix = standing(x, height, y, treeSize(id) * 1.1, variation(id, 14) * Math.PI * 2, new THREE.Matrix4());
    groups.get(key)!.push({ species, matrix, color });
  }
  return [...groups.values()].map((trees) => {
    const mesh = new THREE.InstancedMesh(shapeOf(trees[0].species), material, trees.length);
    trees.forEach(({ matrix, color }, index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color);
    });
    return mesh;
  });
}
