import type { WorldState } from '../simulation';
import { translate } from './i18n';

/**
 * The status display: a few facts of the world, read from the Simulation
 * state and shown as text: the day number, the time of day, the number of
 * Villagers and of those without a Home, the Wood and the Berries at the Camp.
 */
export interface StatusDisplay {
  /** Show the state as it is now. Call it every frame. */
  update(state: WorldState): void;
}

/** A Day starts at dawn; the status display calls that moment 06:00. */
const DAWN_HOUR = 6;
/** The time is shown in steps of this many minutes, so that it does not flicker. */
const MINUTES_SHOWN = 10;

export function createStatusDisplay(parent: HTMLElement): StatusDisplay {
  const root = document.createElement('div');
  root.className = 'status-display';
  const day = addPart(root, 'status-day');
  const time = addPart(root, 'status-time');
  const light = addPart(root, 'status-light');
  const villagers = addPart(root, 'status-villagers');
  const withoutHome = addPart(root, 'status-without-home');
  const wood = addPart(root, 'status-wood');
  const berries = addPart(root, 'status-berries');
  parent.append(root);

  return {
    update({ clock, villagers: people, buildings }) {
      // Translated on every update, so the text follows the language switch.
      setText(day, `${translate('day')} ${clock.day}`);
      setText(time, clockTime(clock.timeOfDay));
      setText(light, clock.isNight ? '☾' : '☀');
      const lightName = translate(clock.isNight ? 'night' : 'daylight');
      if (light.title !== lightName) light.title = lightName;
      setText(villagers, `${translate('villagers')}: ${people.length}`);
      const homeless = people.filter((villager) => villager.home === null).length;
      setText(withoutHome, `${translate('withoutHome')}: ${homeless}`);
      // A map with no place for a Camp has no stock to show.
      const camp = buildings.find((building) => building.type === 'camp');
      setText(wood, camp ? `${translate('campWood')}: ${camp.resources.wood}` : '');
      setText(berries, camp ? `${translate('campBerries')}: ${camp.resources.berries}` : '');
    },
  };
}

/** The time of day as a 24-hour clock: dawn is 06:00, and a Day covers 24 hours. */
function clockTime(timeOfDay: number): string {
  const minutesInDay = 24 * 60;
  const minutes = (DAWN_HOUR * 60 + Math.floor((timeOfDay * minutesInDay) / MINUTES_SHOWN) * MINUTES_SHOWN) % minutesInDay;
  const hours = Math.floor(minutes / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function addPart(root: HTMLElement, className: string): HTMLElement {
  const part = document.createElement('span');
  part.className = className;
  root.append(part);
  return part;
}

/** Touch the page only when the text really changed. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
