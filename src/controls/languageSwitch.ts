import { followLanguage, languages, setLanguage, translate } from './i18n';

/**
 * The language switch: one button per language of the translation table. The
 * game starts in the browser's language; the Player can pick the other here.
 */
export function createLanguageSwitch(parent: HTMLElement): void {
  const root = document.createElement('div');
  root.className = 'language-switch';
  root.setAttribute('role', 'group');

  const buttons = languages.map((language) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.lang = language;
    button.textContent = language.toUpperCase();
    // A click with the mouse does not take the keyboard focus away from the game.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => setLanguage(language));
    root.append(button);
    return { language, button };
  });
  parent.append(root);

  followLanguage((current) => {
    const name = translate('language', current);
    root.title = name;
    root.setAttribute('aria-label', name);
    for (const { language, button } of buttons) {
      button.setAttribute('aria-pressed', String(language === current));
    }
  });
}
