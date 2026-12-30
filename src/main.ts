/**
 * Wires the four modules together: Simulation, Renderer, Controls and HUD,
 * Game loop. Nothing else lives here.
 */
import { createBrushControls } from './controls/brush';
import { createCameraControls } from './controls/camera';
import { createHud } from './controls/hud';
import { browserLanguage } from './controls/i18n';
import { chooseSeed } from './controls/seed';
import { createGameLoop } from './loop/gameLoop';
import { createRenderer } from './renderer';
import { createWorld, defaultSettings } from './simulation';

const canvas = document.querySelector<HTMLCanvasElement>('#view');
const hudRoot = document.querySelector<HTMLElement>('#hud');
if (!canvas || !hudRoot) throw new Error('The page is missing its canvas or its HUD element.');

const seed = chooseSeed();
const world = createWorld(seed, defaultSettings);

const renderer = createRenderer(canvas, world.state);
const camera = createCameraControls(canvas, world.state.terrain);
createHud(hudRoot, seed);
const brush = createBrushControls({
  surface: canvas,
  barParent: document.body,
  language: browserLanguage(),
  submit: (intervention) => world.submit(intervention),
  groundPointAt: (clientX, clientY) => renderer.groundPointAt(clientX, clientY),
  showCursor: (cursor) => renderer.showBrushCursor(cursor),
});
window.addEventListener('resize', () => renderer.resize());

createGameLoop({
  stepSeconds: defaultSettings.stepSeconds,
  advance: () => world.advance(),
  onFrame: ({ realSeconds }) => {
    brush.update();
    renderer.draw(world.state, camera.update(realSeconds));
  },
}).start();
