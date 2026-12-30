/**
 * Wires the four modules together: Simulation, Renderer, Controls and HUD,
 * Game loop. Nothing else lives here.
 */
import { createBrushControls } from './controls/brush';
import { createCameraControls } from './controls/camera';
import { createHud } from './controls/hud';
import { createLanguageSwitch } from './controls/languageSwitch';
import { chooseSeed } from './controls/seed';
import { createStatusDisplay } from './controls/statusDisplay';
import { createTimeControls } from './controls/timeControls';
import { createGameLoop } from './loop/gameLoop';
import { createRenderer } from './renderer';
import { createWorld, defaultSettings } from './simulation';

const canvas = document.querySelector<HTMLCanvasElement>('#view');
const hudRoot = document.querySelector<HTMLElement>('#hud');
const timePanel = document.querySelector<HTMLElement>('#time-panel');
if (!canvas || !hudRoot || !timePanel) throw new Error('The page is missing its canvas or a HUD element.');

const seed = chooseSeed();
const world = createWorld(seed, defaultSettings);

const renderer = createRenderer(canvas, world.state);
// The camera starts on the Camp, close enough to tell the Villagers apart.
const camp = world.state.buildings.find((building) => building.type === 'camp');
const camera = createCameraControls(canvas, world.state.terrain, camp && { x: camp.x, y: camp.y, distance: 90 });
createHud(hudRoot, seed);
const brush = createBrushControls({
  surface: canvas,
  barParent: document.body,
  submit: (intervention) => world.submit(intervention),
  groundPointAt: (clientX, clientY) => renderer.groundPointAt(clientX, clientY),
  showCursor: (cursor) => renderer.showBrushCursor(cursor),
});
window.addEventListener('resize', () => renderer.resize());

const status = createStatusDisplay(timePanel);

const loop = createGameLoop({
  stepSeconds: defaultSettings.stepSeconds,
  advance: () => world.advance(),
  // Runs every frame, also while paused, so the camera, the brush and the HUD keep working.
  onFrame: ({ realSeconds, stepProgress }) => {
    status.update(world.state);
    brush.update();
    renderer.draw(world.state, camera.update(realSeconds), stepProgress);
  },
});
createTimeControls(timePanel, loop);
createLanguageSwitch(timePanel);
loop.start();
