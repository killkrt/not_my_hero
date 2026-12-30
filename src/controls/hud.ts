import { browserLanguage, translate } from './i18n';

/**
 * The HUD: the text laid over the picture. For now it shows the seed of the
 * map, so the Player can note it and replay the map, and how to move the camera.
 */
export function createHud(root: HTMLElement, seed: number): void {
  const language = browserLanguage();
  document.documentElement.lang = language;

  const seedLine = document.createElement('div');
  seedLine.className = 'hud-seed';
  seedLine.textContent = `${translate('seed', language)}: ${seed}`;

  const help = document.createElement('div');
  help.className = 'hud-help';
  help.textContent = translate('cameraHelp', language);

  root.replaceChildren(seedLine, help);
}
