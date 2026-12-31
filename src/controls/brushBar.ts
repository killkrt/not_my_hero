import { zoneColors } from '../renderer';
import { followLanguage, translate } from './i18n';
import type { TextKey } from './i18n';

/** What the brush does: paint a Zone Type, or erase. */
export type BrushTool = 'housing' | 'foraging' | 'eraser';

/** The colour that stands for each tool, on its button and on the brush cursor, as 0xRRGGBB. */
export const brushToolColors: Readonly<Record<BrushTool, number>> = {
  housing: zoneColors.housing,
  foraging: zoneColors.foraging,
  eraser: 0xf4f1e8,
};

/** The key that picks each tool. */
export const brushToolKeys: Readonly<Record<BrushTool, string>> = {
  housing: 'h',
  foraging: 'f',
  eraser: 'r',
};

/** The keys that make the brush smaller and larger. */
export const BRUSH_SMALLER_KEY = ',';
export const BRUSH_LARGER_KEY = '.';

const toolLabels: Readonly<Record<BrushTool, TextKey>> = {
  housing: 'zoneHousing',
  foraging: 'zoneForaging',
  eraser: 'brushEraser',
};

const tools: readonly BrushTool[] = ['housing', 'foraging', 'eraser'];

/**
 * The brush bar: the on-screen controls of the brush. It only shows what the
 * brush is set to and reports what the Player clicks; the brush itself lives
 * in `brush.ts`. Its labels follow the language switch.
 *
 * There is, on purpose, no control here that places a Building.
 */
export interface BrushBar {
  /** Mark the tool in use, or none with `null`. */
  showTool(tool: BrushTool | null): void;
  /** Show the brush radius, in metres. */
  showRadius(radius: number): void;
}

export interface BrushBarOptions {
  readonly minRadius: number;
  readonly maxRadius: number;
  /** The Player clicked the button of a tool. */
  readonly onTool: (tool: BrushTool) => void;
  /** The Player moved the size slider to this radius, in metres. */
  readonly onRadius: (radius: number) => void;
}

export function createBrushBar(parent: HTMLElement, options: BrushBarOptions): BrushBar {
  const bar = document.createElement('div');
  bar.className = 'brush-bar';

  const row = document.createElement('div');
  row.className = 'brush-row';

  const buttons = new Map<BrushTool, { button: HTMLButtonElement; label: HTMLSpanElement }>();
  for (const tool of tools) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'brush-tool';
    button.dataset.tool = tool;
    button.setAttribute('aria-pressed', 'false');

    const swatch = document.createElement('span');
    swatch.className = 'brush-swatch';
    swatch.style.background = cssColor(brushToolColors[tool]);
    const label = document.createElement('span');
    button.append(swatch, label, keyCap(brushToolKeys[tool].toUpperCase()));

    button.addEventListener('click', () => {
      options.onTool(tool);
      // Keep the keyboard with the game: a focused button would swallow the next key.
      button.blur();
    });
    buttons.set(tool, { button, label });
    row.append(button);
  }

  const size = document.createElement('label');
  size.className = 'brush-size';
  const sizeLabel = document.createElement('span');
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = String(options.minRadius);
  slider.max = String(options.maxRadius);
  slider.step = '1';
  slider.tabIndex = -1;
  const sizeValue = document.createElement('output');
  sizeValue.className = 'brush-size-value';
  size.append(sizeLabel, slider, sizeValue, keyCap(BRUSH_SMALLER_KEY), keyCap(BRUSH_LARGER_KEY));
  slider.addEventListener('input', () => options.onRadius(Number(slider.value)));
  // Same as the buttons: give the keyboard back once the Player lets go, wherever that is and also when the size is the
  // same as before. A click on the label counts as one on the slider, but comes after the button is up.
  window.addEventListener('pointerup', () => slider.blur());
  slider.addEventListener('click', () => slider.blur());
  row.append(size);

  const help = document.createElement('div');
  help.className = 'brush-help';

  bar.append(row, help);
  parent.append(bar);

  followLanguage((language) => {
    for (const tool of tools) buttons.get(tool)!.label.textContent = translate(toolLabels[tool], language);
    sizeLabel.textContent = translate('brushSize', language);
    help.textContent = translate('brushHelp', language);
  });

  return {
    showTool(tool) {
      for (const [name, { button }] of buttons) {
        button.setAttribute('aria-pressed', String(name === tool));
      }
    },
    showRadius(radius) {
      slider.value = String(radius);
      sizeValue.textContent = `${radius} m`;
    },
  };
}

function keyCap(key: string): HTMLElement {
  const cap = document.createElement('kbd');
  cap.textContent = key;
  return cap;
}

function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
