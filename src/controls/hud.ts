import { followLanguage, translate } from './i18n';

/**
 * The HUD: the text laid over the picture. For now it shows the seed of the
 * map, so the Player can note it and replay the map, and how to move the camera.
 */
export function createHud(root: HTMLElement, seed: number): void {
  const seedLine = document.createElement('div');
  seedLine.className = 'hud-seed';

  const help = document.createElement('div');
  help.className = 'hud-help';

  followLanguage((language) => {
    seedLine.textContent = `${translate('seed', language)}: ${seed}`;
    help.textContent = translate('cameraHelp', language);
  });

  root.replaceChildren(seedLine, help);
}
