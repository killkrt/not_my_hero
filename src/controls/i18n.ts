/**
 * The translation table. Every piece of game text shown to the Player comes
 * from here, in Italian and English. The language follows the browser.
 */
const texts = {
  en: {
    seed: 'Seed',
    cameraHelp: 'Move: W A S D or arrows · Rotate: Q E or right-drag · Zoom: wheel or Z X',
    zoneHousing: 'Housing',
    zoneForaging: 'Foraging',
    brushEraser: 'Eraser',
    brushSize: 'Brush size',
    brushHelp: 'Paint Zones: pick one, then left-drag on the land · Put the brush away: Esc',
  },
  it: {
    seed: 'Seme',
    cameraHelp: 'Muovi: W A S D o frecce · Ruota: Q E o trascina col tasto destro · Zoom: rotella o Z X',
    zoneHousing: 'Abitazioni',
    zoneForaging: 'Raccolta',
    brushEraser: 'Gomma',
    brushSize: 'Pennello',
    brushHelp: 'Dipingi le Zone: scegline una, poi trascina col tasto sinistro sul terreno · Riponi il pennello: Esc',
  },
} as const;

export type Language = keyof typeof texts;
export type TextKey = keyof (typeof texts)['en'];

export function browserLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
}

export function translate(key: TextKey, language: Language): string {
  return texts[language][key];
}
