import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainHeightAt } from '../simulation';
import type { Resource, WorldState } from '../simulation';

/**
 * Villagers as placeholder figures, drawn with instancing: one draw call,
 * however many Villagers there are.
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

const BODY_RADIUS = 0.32;
const BODY_HEIGHT = 1.7;
const TUNIC = new THREE.Color(0xf2e3c2);
/** A starving Villager is drawn in this colour, to stand out from the others. */
const STARVING = new THREE.Color(0xc23b22);

/** What a Villager carries is drawn as a log in this colour, held in front of its chest. */
const loadColors: Record<Resource, THREE.Color> = { wood: new THREE.Color(0x7a4a24), berries: new THREE.Color(0x9c2a5b) };

/** An axe or a hammer in the hand of a Villager at work swings once in this many steps. */
const STEPS_PER_SWING = 9;
const SHOULDER_HEIGHT = 1.25;

export function createVillagersLayer(): VillagersLayer {
  const object = new THREE.Group();
  const geometry = new THREE.CapsuleGeometry(BODY_RADIUS, BODY_HEIGHT - 2 * BODY_RADIUS, 3, 8).translate(0, BODY_HEIGHT / 2, 0);
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true });
  const loadGeometry = new THREE.CylinderGeometry(0.15, 0.15, 1.3, 6).rotateZ(Math.PI / 2).translate(0, 1.15, BODY_RADIUS + 0.12);
  // The tool points up from the hand, which is at the origin, with its head at the far end.
  const toolGeometry = mergeGeometries([
    new THREE.BoxGeometry(0.09, 1.1, 0.09).translate(0, 0.55, 0),
    new THREE.BoxGeometry(0.14, 0.26, 0.5).translate(0, 1.05, 0.12),
  ]);
  const toolMaterial = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 1, metalness: 0, flatShading: true });
  const matrix = new THREE.Matrix4();
  const toolMatrix = new THREE.Matrix4();

  let mesh: THREE.InstancedMesh | null = null;
  let loads: THREE.InstancedMesh | null = null;
  let tools: THREE.InstancedMesh | null = null;
  let capacity = 0;

  // Where each Villager was at the step drawn before (`from`) and at the step drawn now (`to`), as x, y pairs.
  let from = new Float64Array(0);
  let to = new Float64Array(0);
  let known = 0;
  let stepDrawn = -1;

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
        from[index * 2] = x;
        from[index * 2 + 1] = y;
      }
      to[index * 2] = x;
      to[index * 2 + 1] = y;
    }
    known = villagers.length;
    stepDrawn = state.step;
  }

  return {
    object,
    sync(state, stepProgress) {
      const { terrain, villagers } = state;
      if (state.step !== stepDrawn || villagers.length !== known) remember(state);

      if (!mesh || !loads || !tools || villagers.length > capacity) {
        for (const old of [mesh, loads, tools]) {
          if (!old) continue;
          object.remove(old);
          old.dispose();
        }
        capacity = Math.max(16, Math.ceil(villagers.length * 1.25));
        mesh = new THREE.InstancedMesh(geometry, material, capacity);
        loads = new THREE.InstancedMesh(loadGeometry, material, capacity);
        tools = new THREE.InstancedMesh(toolGeometry, toolMaterial, capacity);
        // Villagers walk all over the map, so the shape's own bounds say nothing useful.
        mesh.frustumCulled = false;
        loads.frustumCulled = false;
        tools.frustumCulled = false;
        object.add(mesh, loads, tools);
      }

      const progress = Math.min(Math.max(stepProgress, 0), 1);
      let loadCount = 0;
      let toolCount = 0;
      for (let index = 0; index < villagers.length; index++) {
        const x = from[index * 2] + (to[index * 2] - from[index * 2]) * progress;
        const y = from[index * 2 + 1] + (to[index * 2 + 1] - from[index * 2 + 1]) * progress;
        matrix.makeTranslation(x, terrainHeightAt(terrain, x, y), y);
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, villagers[index].starving ? STARVING : TUNIC);
        const { activity, carrying } = villagers[index];
        const standsStill = from[index * 2] === to[index * 2] && from[index * 2 + 1] === to[index * 2 + 1];
        if (standsStill && !carrying && (activity === 'work' || activity === 'build')) {
          // Felling a tree or building. Not everybody swings in time.
          toolMatrix.makeRotationX(swingAngle(state.step + progress + index * 4)).setPosition(BODY_RADIUS, SHOULDER_HEIGHT, 0.2);
          tools.setMatrixAt(toolCount, toolMatrix.premultiply(matrix));
          toolCount += 1;
        }
        if (!carrying) continue;
        loads.setMatrixAt(loadCount, matrix);
        loads.setColorAt(loadCount, loadColors[carrying]);
        loadCount += 1;
      }
      mesh.count = villagers.length;
      loads.count = loadCount;
      tools.count = toolCount;
      for (const { instanceMatrix, instanceColor } of [mesh, loads, tools]) {
        instanceMatrix.needsUpdate = true;
        if (instanceColor) instanceColor.needsUpdate = true;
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
