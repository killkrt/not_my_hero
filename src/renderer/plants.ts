import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { BerryBush, Tree, WorldState } from '../simulation';
import { InstancedShape } from './instancedShape';

/**
 * Trees and berry bushes as placeholder shapes, drawn with instancing: one
 * draw call per shape, however many plants there are.
 */
export interface PlantsLayer {
  readonly object: THREE.Object3D;
  /**
   * Make the shapes match the trees and berry bushes in the state.
   * `stepProgress` is how far the world is into its next step, from 0 to 1.
   */
  sync(state: WorldState, stepProgress: number): void;
}

const TRUNK_HEIGHT = 2.2;
const CROWN_HEIGHT = 5.5;
/** A tree that is gone from the state is seen falling over for this many steps. Looks only. */
const STEPS_TO_FALL = 14;
/** A bush shows one berry shape per unit of Berries on it, up to this many. */
const MOST_BERRIES_SHOWN = 24;

export function createPlantsLayer(): PlantsLayer {
  const object = new THREE.Group();

  const trunk = new THREE.CylinderGeometry(0.28, 0.38, TRUNK_HEIGHT, 6).translate(0, TRUNK_HEIGHT / 2, 0);
  const crown = new THREE.ConeGeometry(1.9, CROWN_HEIGHT, 7).translate(0, TRUNK_HEIGHT + CROWN_HEIGHT / 2 - 0.4, 0);
  const trunks = new InstancedShape(object, trunk, 0x6b4a2e);
  const crowns = new InstancedShape(object, crown, 0x2f6b3a);
  const fallingTrunks = new InstancedShape(object, trunk, 0x6b4a2e);
  const fallingCrowns = new InstancedShape(object, crown, 0x2f6b3a);
  // A bush with Berries is wide and reddish and dotted with them; an empty one is a small, dull green shrub.
  const bush = new THREE.IcosahedronGeometry(BUSH_RADIUS, 1).scale(1, BUSH_FLATNESS, 1).translate(0, BUSH_MIDDLE, 0);
  const bushesWithBerries = new InstancedShape(object, bush, 0x7d4a5e);
  const emptyBushes = new InstancedShape(object, bush.clone().scale(0.75, 0.75, 0.75), 0x7f8a4e);
  const berries = new InstancedShape(object, new THREE.OctahedronGeometry(0.13, 0), 0xd01f5a);

  // What is on screen now. The shapes are only rebuilt when the state's plants change.
  // Every change of the trees gives the state another list of them, also when one goes as another comes back.
  let drawnTrees: WorldState['trees'] | null = null;
  /** The trees felled a moment ago, and the step they were first missed at. */
  let falling: { readonly tree: Tree; readonly since: number }[] = [];
  // The list of the bushes is replaced in the same way, each time the Berries on one of them change.
  let drawnBushes: WorldState['berryBushes'] | null = null;

  return {
    object,
    sync(state, stepProgress) {
      const { terrain, trees, berryBushes } = state;
      const place = (tree: Tree): Placement => ({
        x: tree.x,
        y: tree.y,
        height: terrainHeightAt(terrain, tree.x, tree.y),
        scale: 0.75 + 0.5 * variation(tree.id),
      });
      if (trees !== drawnTrees) {
        if (drawnTrees) {
          const standing = new Set(trees);
          for (const tree of drawnTrees) if (!standing.has(tree)) falling.push({ tree, since: state.step });
        }
        show(trunks, trees, place);
        show(crowns, trees, place);
        drawnTrees = trees;
      }
      if (falling.length > 0) {
        falling = falling.filter(({ since }) => state.step - since < STEPS_TO_FALL);
        const placeFalling = ({ tree, since }: (typeof falling)[number]): Placement => {
          const fallen = Math.min((state.step - since + stepProgress) / STEPS_TO_FALL, 1);
          // Slowly at first, then faster and faster, each tree its own way.
          return { ...place(tree), tilt: (fallen * fallen * Math.PI) / 2, turn: variation(tree.id) * 2 * Math.PI };
        };
        show(fallingTrunks, falling, placeFalling);
        show(fallingCrowns, falling, placeFalling);
      }
      if (berryBushes !== drawnBushes) {
        const placeBush = (bush: BerryBush): Placement => ({
          x: bush.x,
          y: bush.y,
          height: terrainHeightAt(terrain, bush.x, bush.y),
          scale: 0.8 + 0.4 * variation(bush.id),
        });
        const full = berryBushes.filter((bush) => bush.berries > 0);
        show(bushesWithBerries, full, placeBush);
        show(
          emptyBushes,
          berryBushes.filter((bush) => bush.berries === 0),
          placeBush,
        );
        show(
          berries,
          full.flatMap((bush) => berriesOn(placeBush(bush), Math.min(bush.berries, MOST_BERRIES_SHOWN))),
          (berry) => berry,
        );
        drawnBushes = berryBushes;
      }
    },
  };
}

const BUSH_RADIUS = 0.9;
const BUSH_FLATNESS = 0.7;
const BUSH_MIDDLE = 0.45;
/** Turning by this much from one berry to the next, in radians, spreads them evenly all around a bush. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Where the berries sit on a bush: all around it, from the top down to about half its height. */
function berriesOn(bush: Placement, count: number): Placement[] {
  return Array.from({ length: count }, (_, index) => {
    const up = 0.95 - (0.85 * index) / MOST_BERRIES_SHOWN;
    const out = Math.sqrt(1 - up * up) * BUSH_RADIUS * bush.scale;
    return {
      x: bush.x + out * Math.cos(index * GOLDEN_ANGLE),
      y: bush.y + out * Math.sin(index * GOLDEN_ANGLE),
      height: bush.height + (BUSH_MIDDLE + up * BUSH_RADIUS * BUSH_FLATNESS) * bush.scale,
      scale: 1,
    };
  });
}

interface Placement {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly scale: number;
  /** How far the plant leans over, in radians, and which way. Upright when left out. */
  readonly tilt?: number;
  readonly turn?: number;
}

const matrix = new THREE.Matrix4();
const scaling = new THREE.Vector3();
const rotation = new THREE.Euler(0, 0, 0, 'YXZ');

/** Draw a shape once for each item, where `place` puts it. */
function show<T>(shape: InstancedShape, items: readonly T[], place: (item: T) => Placement): void {
  const mesh = shape.drawn(items.length);
  for (let i = 0; i < items.length; i++) {
    const { x, y, height, scale, tilt = 0, turn = 0 } = place(items[i]);
    if (tilt === 0) matrix.makeScale(scale, scale, scale);
    else matrix.makeRotationFromEuler(rotation.set(tilt, turn, 0)).scale(scaling.setScalar(scale));
    matrix.setPosition(x, height, y);
    mesh.setMatrixAt(i, matrix);
  }
}

/** A fixed number in [0, 1) for each id, so that plants do not all look the same size. Looks only. */
function variation(id: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
