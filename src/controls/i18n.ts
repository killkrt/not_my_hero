/**
 * The translation table. Every piece of game text shown to the Player comes
 * from here, in Italian and English. The language follows the browser at
 * first, and the Player can switch it.
 *
 * Text that stays on screen must follow the switch: set it inside
 * `followLanguage`, or read `translate(key)` again whenever it is redrawn.
 */
const texts = {
  en: {
    seed: 'Seed',
    cameraHelp: 'Move: W A S D or arrows · Rotate: Q E or right-drag · Zoom: wheel or Z X',
    day: 'Day',
    daylight: 'Daylight',
    night: 'Night',
    pause: 'Pause',
    resume: 'Resume',
    speed: 'Speed',
    key: 'key',
    spaceKey: 'Space',
    language: 'Language',
    villagers: 'Villagers',
    withoutHome: 'Without a Home',
    campWood: 'Wood at the Camp',
    campBerries: 'Berries at the Camp',
    zoneHousing: 'Housing',
    zoneForaging: 'Foraging',
    brushEraser: 'Eraser',
    brushSize: 'Brush size',
    brushHelp: 'Paint Zones: pick one, then left-drag on the land · Put the brush away: Esc',
  },
  it: {
    seed: 'Seme',
    cameraHelp: 'Muovi: W A S D o frecce · Ruota: Q E o trascina col tasto destro · Zoom: rotella o Z X',
    day: 'Giorno',
    daylight: 'Luce del giorno',
    night: 'Notte',
    pause: 'Pausa',
    resume: 'Riprendi',
    speed: 'Velocità',
    key: 'tasto',
    spaceKey: 'Spazio',
    language: 'Lingua',
    villagers: 'Abitanti',
    withoutHome: 'Senza Casa',
    campWood: 'Legna all’Accampamento',
    campBerries: 'Bacche all’Accampamento',
    zoneHousing: 'Abitazioni',
    zoneForaging: 'Raccolta',
    brushEraser: 'Gomma',
    brushSize: 'Pennello',
    brushHelp: 'Dipingi le Zone: scegline una, poi trascina col tasto sinistro sul terreno · Riponi il pennello: Esc',
  },
} as const;

export type Language = keyof typeof texts;
export type TextKey = keyof (typeof texts)['en'];

/** Every language of the table, in the order the language switch shows them. */
export const languages = Object.keys(texts) as Language[];

export function browserLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
}

let current: Language = browserLanguage();
document.documentElement.lang = current;
const followers: Array<(language: Language) => void> = [];

/** The language the game text is shown in now. */
export function currentLanguage(): Language {
  return current;
}

/** Switch the game text to another language. */
export function setLanguage(language: Language): void {
  if (language === current) return;
  current = language;
  document.documentElement.lang = language;
  for (const follower of followers) follower(language);
}

/** Call `follower` now, and again every time the language changes. */
export function followLanguage(follower: (language: Language) => void): void {
  followers.push(follower);
  follower(current);
}

/** The text for `key`, in the current language unless another is asked for. */
export function translate(key: TextKey, language: Language = current): string {
  return texts[language][key];
}
