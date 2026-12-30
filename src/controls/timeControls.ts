import { followLanguage, translate } from './i18n';

/**
 * The time controls: pause, and run the game at 1x, 2x or 4x, from buttons on
 * screen and from the keyboard.
 *
 * - Pause and resume: Space.
 * - Speed: the key with the same number, 1, 2 or 4. Picking a speed also resumes.
 *
 * The controls only set the speed of the Game loop, which turns it into more
 * or fewer fixed steps per frame. Nothing here touches the Simulation.
 */

/** What the time controls drive: the Game loop. A speed of 0 is paused. */
export interface SpeedTarget {
  speed: number;
}

/** The speeds on offer, each with the keys that pick it. */
const SPEEDS = [
  { speed: 1, key: '1', codes: ['Digit1', 'Numpad1'] },
  { speed: 2, key: '2', codes: ['Digit2', 'Numpad2'] },
  { speed: 4, key: '4', codes: ['Digit4', 'Numpad4'] },
] as const;
const PAUSE_CODE = 'Space';

export function createTimeControls(parent: HTMLElement, target: SpeedTarget): void {
  let paused = false;
  let speed: number = SPEEDS[0].speed;

  const root = document.createElement('div');
  root.className = 'time-controls';
  const pauseButton = addButton(root, () => {
    paused = !paused;
    apply();
  });
  pauseButton.className = 'pause-button';
  const speedButtons = SPEEDS.map((choice) => {
    const button = addButton(root, () => pick(choice.speed));
    button.textContent = `${choice.speed}x`;
    return button;
  });
  parent.append(root);

  function pick(chosen: number): void {
    speed = chosen;
    paused = false;
    apply();
  }

  /** Pass the choice on to the Game loop and show it on the buttons. */
  function apply(): void {
    target.speed = paused ? 0 : speed;
    root.classList.toggle('is-paused', paused);
    pauseButton.setAttribute('aria-pressed', String(paused));
    SPEEDS.forEach((choice, index) => {
      speedButtons[index].setAttribute('aria-pressed', String(choice.speed === speed));
    });
    label();
  }

  function label(): void {
    pauseButton.textContent = paused ? '▶\uFE0E' : '❙❙';
    const pauseName = `${translate(paused ? 'resume' : 'pause')} (${translate('spaceKey')})`;
    pauseButton.title = pauseName;
    pauseButton.setAttribute('aria-label', pauseName);
    SPEEDS.forEach((choice, index) => {
      speedButtons[index].title = `${translate('speed')} ${choice.speed}x (${translate('key')} ${choice.key})`;
    });
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
    if (event.code === PAUSE_CODE) {
      // A button that has the keyboard focus answers Space itself.
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      paused = !paused;
      apply();
      return;
    }
    const choice = SPEEDS.find(({ codes }) => (codes as readonly string[]).includes(event.code));
    if (choice) pick(choice.speed);
  });

  apply();
  followLanguage(label);
}

function addButton(root: HTMLElement, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  // A click with the mouse does not take the keyboard focus, so Space keeps meaning "pause".
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', onClick);
  root.append(button);
  return button;
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}
