/** What the controls share about reading the keyboard and the mouse. */

/** Whether a key press is meant for the game: neither a shortcut of the browser nor something typed into a text box. */
export function isGameKey(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const { target } = event;
  if (target instanceof HTMLTextAreaElement) return false;
  // Nothing is typed into a slider, even when it has the keyboard focus.
  return !(target instanceof HTMLInputElement) || target.type === 'range';
}

/** The mouse buttons, each with its number in `PointerEvent.button` and its bit in `PointerEvent.buttons`. */
const mouseButtons = {
  left: { number: 0, bit: 1 },
  middle: { number: 1, bit: 4 },
  right: { number: 2, bit: 2 },
} as const;

export interface ButtonHandlers {
  /** The button went down over the element. */
  readonly press: (event: PointerEvent) => void;
  /** The button is not down any more. Also called now and then when it was not down before. */
  readonly release: () => void;
}

/**
 * Follow one mouse button over an element, whatever the other buttons do. The
 * browser sends `pointerdown` only for the first button that goes down and
 * `pointerup` only for the last one that is let go; what the buttons do in
 * between comes as `pointermove`.
 */
export function followButton(element: HTMLElement, button: keyof typeof mouseButtons, handlers: ButtonHandlers): void {
  const { number, bit } = mouseButtons[button];
  const look = (event: PointerEvent) => {
    if ((event.buttons & bit) === 0) handlers.release();
    else if (event.button === number) {
      // The browser lets go of the pointer by itself when the last button is up.
      element.setPointerCapture(event.pointerId);
      event.preventDefault();
      handlers.press(event);
    }
  };
  element.addEventListener('pointerdown', look);
  element.addEventListener('pointermove', look);
  element.addEventListener('pointerup', look);
  element.addEventListener('pointercancel', () => handlers.release());
}
