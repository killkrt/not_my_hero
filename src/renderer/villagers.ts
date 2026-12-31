import * as THREE from 'three';
import { terrainHeightAt } from '../simulation';
import type { Resource, WorldState } from '../simulation';
import { InstancedShape } from './instancedShape';
import { variation } from './random';
import { createVillagerMaterial, loadShapes, toolShape, villagerFigure } from './villagerShapes';

/**
 * Villagers as small figures, drawn with instancing: one draw call, however
 * many Villagers there are, and one for each kind of thing they hold.
 *
 * The Simulation moves Villagers once per step, which is less often than the
 * screen is drawn. To look smooth, each figure is drawn on its way from where
 * its Villager was one step ago to where it is now. That makes the picture one
 * step late, which cannot be seen. The older positions are only a memory of
 * what the state showed before; they are not game facts.
 */
export interface VillagersLayer {
  readonly object: THREE.Object3D;
  /**
   * Make the figures match the Villagers in the state.
   * `stepProgress` is how far the world is into its next step, from 0 to 1.
   */
  sync(state: WorldState, stepProgress: number): void;
}

/** The clothes are dyed with plants, in muted colours. None is close to the red of the starving. */
const TUNICS = [0xe6d7b4, 0xb9a27a, 0x8fa07a, 0x7f95a6, 0xc9b26a, 0xa9917f].map((color) => new THREE.Color(color));
/** A starving Villager is drawn in this colour, to stand out from the others. */
const STARVING = new THREE.Color(0xd42a14);

const resources = Object.keys(loadShapes) as readonly Resource[];

/** How far the legs swing to either side while walking, in radians, and how far one swing takes, in metres. */
const LONGEST_STRIDE = 0.6;
const METRES_PER_SWING = 0.75;
/** A Villager that moves less than this in a step, in metres, is standing. */
const STANDING = 0.01;
/** How much of the way to its new direction a Villager turns in a second: 1 - 1/e of it, this many times. */
const TURNS_PER_SECOND = 9;

/** An axe or a hammer in the hand of a Villager at work swings once in this many steps. */
const STEPS_PER_SWING = 9;
const HAND = { x: 0.36, y: 1.2, z: 0.25 };
/** Somebody picking Berries bends over the bush once in this many steps, at most this far, in radians. */
const STEPS_PER_BEND = 16;
const DEEPEST_BEND = 0.7;

export function createVillagersLayer(): VillagersLayer {
  const object = new THREE.Group();
  const material = createVillagerMaterial();
  const hold = { numbers: ['stride'] };
  const figures = new InstancedShape(object, villagerFigure(), material, hold);
  const loads = resources.map((resource) => ({ resource, shape: new InstancedShape(object, loadShapes[resource](), material, hold) }));
  const tools = new InstancedShape(object, toolShape(), material, hold);
  const matrix = new THREE.Matrix4();
  const partMatrix = new THREE.Matrix4();

  // Where each Villager was at the step drawn before (`from`) and at the step drawn now (`to`), as x, y pairs.
  let from = new Float64Array(0);
  let to = new Float64Array(0);
  let known = 0;
  let stepDrawn = -1;
  /** Which way each Villager looks, as the angle from +z towards +x, and how far it has walked, in metres. */
  let facing = new Float32Array(0);
  let walked = new Float32Array(0);
  let lastDrawn = performance.now();

  /** Take note of the Villagers' new positions after the world has advanced. */
  function remember(state: WorldState): void {
    const { villagers } = state;
    if (to.length < villagers.length * 2) {
      const room = Math.max(32, Math.ceil(villagers.length * 2.5));
      const grownFrom = new Float64Array(room);
      const grownTo = new Float64Array(room);
      grownFrom.set(from);
      grownTo.set(to);
      from = grownFrom;
      to = grownTo;
      const grownFacing = new Float32Array(room / 2 + 1);
      const grownWalked = new Float32Array(room / 2 + 1);
      grownFacing.set(facing);
      grownWalked.set(walked);
      facing = grownFacing;
      walked = grownWalked;
    }
    // After several steps in one frame, only the last of them is left to show:
    // start from where the Villager would have been one step ago on a straight line.
    const steps = stepDrawn < 0 ? 1 : Math.max(state.step - stepDrawn, 1);
    for (let index = 0; index < villagers.length; index++) {
      const x = villagers[index].x;
      const y = villagers[index].y;
      if (index < known) {
        from[index * 2] = x - (x - to[index * 2]) / steps;
        from[index * 2 + 1] = y - (y - to[index * 2 + 1]) / steps;
      } else {
        // A Villager seen for the first time has no earlier position.
        facing[index] = variation(villagers[index].id, 2) * Math.PI * 2;
        from[index * 2] = x;
        from[index * 2 + 1] = y;
      }
      to[index * 2] = x;
      to[index * 2 + 1] = y;
      walked[index] += Math.hypot(x - from[index * 2], y - from[index * 2 + 1]) * steps;
    }
    known = villagers.length;
    stepDrawn = state.step;
  }

  return {
    object,
    sync(state, stepProgress) {
      const { terrain, villagers } = state;
      if (state.step !== stepDrawn || villagers.length !== known) remember(state);

      const now = performance.now();
      const turned = 1 - Math.exp((-TURNS_PER_SECOND * Math.min(now - lastDrawn, 200)) / 1000);
      lastDrawn = now;

      const progress = Math.min(Math.max(stepProgress, 0), 1);
      const figureMesh = figures.drawn(villagers.length);
      const strides = figures.numbers('stride');
      const toolMesh = tools.drawn(villagers.filter(({ gathering, isBuilding }) => gathering === 'wood' || isBuilding).length);
      const loadMeshes = loads.map(({ resource, shape }) => ({
        resource,
        mesh: shape.drawn(villagers.filter(({ carrying }) => carrying === resource).length),
        count: 0,
      }));
      let toolCount = 0;
      for (let index = 0; index < villagers.length; index++) {
        const dx = to[index * 2] - from[index * 2];
        const dy = to[index * 2 + 1] - from[index * 2 + 1];
        const x = from[index * 2] + dx * progress;
        const y = from[index * 2 + 1] + dy * progress;
        const pace = Math.hypot(dx, dy);
        if (pace > STANDING) {
          // Turn the short way around.
          const wanted = Math.atan2(dx, dy) - facing[index];
          facing[index] += Math.atan2(Math.sin(wanted), Math.cos(wanted)) * turned;
        }
        matrix.makeRotationY(facing[index]).setPosition(x, terrainHeightAt(terrain, x, y), y);
        const { id, carrying, gathering, isBuilding, starving } = villagers[index];
        if (gathering === 'berries') {
          const bend = Math.sin((Math.PI * (state.step + progress + index * 5)) / STEPS_PER_BEND) ** 2;
          matrix.multiply(partMatrix.makeRotationX(bend * DEEPEST_BEND));
        }
        figureMesh.setMatrixAt(index, matrix);
        figureMesh.setColorAt(index, starving ? STARVING : TUNICS[Math.floor(variation(id, 1) * TUNICS.length)]);
        const isWalking = pace > STANDING;
        const distance = walked[index] - pace * (1 - progress);
        strides.setX(index, isWalking ? Math.sin((distance / METRES_PER_SWING) * Math.PI) * LONGEST_STRIDE : 0);
        if (gathering === 'wood' || isBuilding) {
          // Not everybody swings in time.
          partMatrix.makeRotationX(swingAngle(state.step + progress + index * 4)).setPosition(HAND.x, HAND.y, HAND.z);
          toolMesh.setMatrixAt(toolCount++, partMatrix.premultiply(matrix));
        }
        const load = loadMeshes.find(({ resource }) => resource === carrying);
        if (load) load.mesh.setMatrixAt(load.count++, matrix);
      }
    },
  };
}

/** How far forward a tool leans, in radians: it is lifted slowly and comes down fast. */
function swingAngle(steps: number): number {
  const phase = (steps % STEPS_PER_SWING) / STEPS_PER_SWING;
  const lifted = phase < 0.7 ? phase / 0.7 : (1 - phase) / 0.3;
  return 1.7 - 2.1 * lifted;
}
