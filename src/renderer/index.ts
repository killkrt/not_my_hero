/**
 * The Renderer: draws the Simulation state with Three.js. It holds no game
 * facts of its own; everything it shows is read from the state it is given.
 *
 * Simulation ground positions (x, y) map to Three.js (x, z); height is Three.js y.
 */
import * as THREE from 'three';
import type { WorldState } from '../simulation';
import { createBuildingsLayer } from './buildings';
import { createLighting } from './lighting';
import { createPlantsLayer } from './plants';
import { buildTerrainMesh, buildWaterMesh } from './terrainMesh';
import type { CameraView } from './view';
import { createVillagersLayer } from './villagers';

export type { CameraView, WorldPoint } from './view';

export interface Renderer {
  /**
   * Draw one frame of the state, seen from the given view. `stepProgress` is
   * how far the world is into its next step, from 0 to 1: with it, what moves
   * is drawn smoothly between steps.
   */
  draw(state: WorldState, view: CameraView, stepProgress?: number): void;
  /** Fit the picture to the canvas after its size on screen changed. */
  resize(): void;
}

const SKY = 0xa9c9e8;

export function createRenderer(canvas: HTMLCanvasElement, state: WorldState): Renderer {
  const webgl = new THREE.WebGLRenderer({ canvas, antialias: true });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  // The lighting colours the sky and the fog to suit the time of day.
  scene.fog = new THREE.Fog(SKY, 600, 2600);

  const camera = new THREE.PerspectiveCamera(50, 1, 1, 5000);

  const lighting = createLighting(scene);

  // The shape of the land does not change in this milestone, so it is built once.
  scene.add(buildTerrainMesh(state.terrain));
  scene.add(buildWaterMesh(state.terrain));

  const plants = createPlantsLayer();
  scene.add(plants.object);
  const buildings = createBuildingsLayer();
  scene.add(buildings.object);
  const villagers = createVillagersLayer();
  scene.add(villagers.object);

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    webgl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();

  return {
    draw(current, view, stepProgress = 0) {
      lighting.sync(current.clock);
      plants.sync(current);
      buildings.sync(current);
      villagers.sync(current, stepProgress);
      camera.position.set(view.eye.x, view.eye.height, view.eye.y);
      camera.lookAt(view.target.x, view.target.height, view.target.y);
      webgl.render(scene, camera);
    },
    resize,
  };
}
