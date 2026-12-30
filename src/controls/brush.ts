import type { BrushCursor, GroundPoint } from '../renderer';
import type { Intervention } from '../simulation';
import { BRUSH_LARGER_KEY, BRUSH_SMALLER_KEY, brushToolColors, brushToolKeys, createBrushBar } from './brushBar';
import type { BrushTool } from './brushBar';
import type { Language } from './i18n';

/**
 * The brush: how the Player paints and erases Zones. It turns the mouse and
 * the keyboard into Interventions.
 *
 * - Pick a tool: the buttons of the brush bar, or H (Housing), F (Foraging),
 *   R (eraser). Picking the tool in use again, or Esc, puts the brush away.
 * - Brush size: the slider, or the comma and full stop keys.
 * - Paint: press or drag with the left mouse button on the land.
 *
 * The camera keeps the other mouse buttons, the wheel and its own keys, so
 * painting and moving the camera never get in each other's way: the camera
 * can even move while a stroke is being dragged.
 *
 * An Intervention takes effect at once, so the brush also works while the
 * game is paused.
 */
export interface BrushControls {
  /**
   * Call once per frame. Keeps the brush cursor under the pointer (the camera
   * may have moved) and, while the button is held, carries the stroke on.
   */
  update(): void;
  /** Rewrite the labels of the brush bar in the given language. */
  setLanguage(language: Language): void;
}

export interface BrushOptions {
  /** Where the Player paints: the element that shows the world. */
  readonly surface: HTMLElement;
  /** Where the brush bar is added. */
  readonly barParent: HTMLElement;
  readonly language: Language;
  /** Submit an Intervention to the Simulation. */
  readonly submit: (intervention: Intervention) => void;
  /** The ground point shown at a point of the page, or `null` if there is none. */
  readonly groundPointAt: (clientX: number, clientY: number) => GroundPoint | null;
  /** Show the brush cursor on the ground, or hide it with `null`. */
  readonly showCursor: (cursor: BrushCursor | null) => void;
}

/** Brush radius, in metres. */
const MIN_RADIUS = 2;
const MAX_RADIUS = 60;
const START_RADIUS = 12;
/** One press of a size key changes the radius by this share of itself (at least 1 m). */
const KEY_RADIUS_STEP = 0.2;
/** Strokes of one drag overlap: the next lands this share of the radius further on. */
const STROKE_SPACING = 0.3;
/** How many times a move of the pointer is halved to fill the gaps of a fast drag. */
const MAX_HALVINGS = 7;
/** Pointer positions closer than this, in pixels, count as the same place on screen. */
const SAME_PLACE_PIXELS = 1.5;
/**
 * Two strokes from the same place on screen can be this many radii apart and
 * still be joined along the ground. Further apart, the gap is a real one (the
 * far side of a ridge) and is left alone.
 */
const JOIN_RADII = 6;

interface PagePoint {
  readonly clientX: number;
  readonly clientY: number;
}

/** A place the stroke went through: where on the page, and where on the ground. */
interface Touch {
  readonly page: PagePoint;
  readonly ground: GroundPoint;
}

export function createBrushControls(options: BrushOptions): BrushControls {
  const { surface, submit, groundPointAt, showCursor } = options;

  /** The tool in use, or `null` while the brush is put away. */
  let tool: BrushTool | null = null;
  let radius = START_RADIUS;
  /** Where the pointer is over the surface, or `null` when it is elsewhere. */
  let pointer: PagePoint | null = null;
  /** True while the left button is held down in a stroke. */
  let painting = false;
  /** The last place the stroke in progress went through. */
  let lastTouch: Touch | null = null;

  const bar = createBrushBar(options.barParent, {
    language: options.language,
    minRadius: MIN_RADIUS,
    maxRadius: MAX_RADIUS,
    onTool: (clicked) => pickTool(clicked),
    onRadius: (value) => setRadius(value),
  });
  bar.showTool(tool);
  bar.showRadius(radius);

  function pickTool(next: BrushTool | null): void {
    // Picking the tool already in use puts the brush away.
    tool = next === tool ? null : next;
    if (tool === null) painting = false;
    lastTouch = null;
    bar.showTool(tool);
    refresh();
  }

  function setRadius(value: number): void {
    radius = Math.min(Math.max(Math.round(value), MIN_RADIUS), MAX_RADIUS);
    bar.showRadius(radius);
    refresh();
  }

  function stamp(ground: GroundPoint): void {
    if (tool === null) return;
    if (tool === 'eraser') submit({ kind: 'eraseZone', x: ground.x, y: ground.y, radius });
    else submit({ kind: 'paintZone', x: ground.x, y: ground.y, radius, zoneType: tool });
  }

  /**
   * Fill the stretch between two places of a stroke, so that a fast drag
   * leaves no gaps. The stretch is followed on screen, not on the ground: each
   * stroke lands where the pointer really passed, and the far side of a hill
   * the pointer skipped over stays unpainted.
   */
  function fill(from: Touch, to: Touch, halvings: number): void {
    const gap = Math.hypot(to.ground.x - from.ground.x, to.ground.y - from.ground.y);
    const spacing = radius * STROKE_SPACING;
    if (gap <= spacing) return;

    const onScreen = Math.hypot(to.page.clientX - from.page.clientX, to.page.clientY - from.page.clientY);
    if (onScreen < SAME_PLACE_PIXELS || halvings === 0) {
      // Same place on screen, different ground: the camera moved under a
      // still pointer. Join the two along the ground, unless they are too far apart.
      if (gap > radius * JOIN_RADII) return;
      const strokes = Math.ceil(gap / spacing);
      for (let i = 1; i < strokes; i++) {
        const t = i / strokes;
        stamp({
          x: from.ground.x + (to.ground.x - from.ground.x) * t,
          y: from.ground.y + (to.ground.y - from.ground.y) * t,
        });
      }
      return;
    }

    const page = {
      clientX: (from.page.clientX + to.page.clientX) / 2,
      clientY: (from.page.clientY + to.page.clientY) / 2,
    };
    const ground = groundPointAt(page.clientX, page.clientY);
    if (!ground) return;
    const middle = { page, ground };
    fill(from, middle, halvings - 1);
    stamp(ground);
    fill(middle, to, halvings - 1);
  }

  /** Put the cursor under the pointer and, in a stroke, paint up to there. */
  function refresh(): void {
    const ground = tool !== null && pointer ? groundPointAt(pointer.clientX, pointer.clientY) : null;
    showCursor(tool !== null && ground ? { x: ground.x, y: ground.y, radius, color: brushToolColors[tool] } : null);
    if (!painting) return;
    if (!pointer || !ground) {
      // Off the land (over the sky, say): the stroke starts afresh where it comes back.
      lastTouch = null;
      return;
    }

    const touch = { page: pointer, ground };
    if (lastTouch === null) {
      stamp(ground);
    } else {
      const moved = Math.hypot(ground.x - lastTouch.ground.x, ground.y - lastTouch.ground.y);
      // Wait until the brush has moved a little: no need to repeat the same stroke every frame.
      if (moved < radius * STROKE_SPACING) return;
      fill(lastTouch, touch, MAX_HALVINGS);
      stamp(ground);
    }
    lastTouch = touch;
  }

  function endStroke(event: PointerEvent): void {
    if (!painting) return;
    painting = false;
    lastTouch = null;
    if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
  }

  surface.addEventListener('pointerdown', (event) => {
    // Only the left button paints. The camera has the middle and the right one.
    if (event.button !== 0 || tool === null) return;
    painting = true;
    lastTouch = null;
    pointer = { clientX: event.clientX, clientY: event.clientY };
    surface.setPointerCapture(event.pointerId);
    event.preventDefault();
    // Paint now, not at the next frame: a quick click must leave its stroke.
    refresh();
  });
  surface.addEventListener('pointermove', (event) => {
    pointer = { clientX: event.clientX, clientY: event.clientY };
  });
  surface.addEventListener('pointerup', endStroke);
  surface.addEventListener('pointercancel', endStroke);
  surface.addEventListener('pointerleave', () => {
    if (!painting) pointer = null;
  });
  window.addEventListener('blur', () => {
    painting = false;
    lastTouch = null;
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
    const key = event.key.toLowerCase();
    // A size key held down keeps resizing; a tool key held down must not flip the tool on and off.
    if (key === BRUSH_SMALLER_KEY) setRadius(radius - keyStep(radius));
    else if (key === BRUSH_LARGER_KEY) setRadius(radius + keyStep(radius));
    else if (event.repeat) return;
    else if (key === 'escape') {
      if (tool !== null) pickTool(null);
    } else if (key === brushToolKeys.housing) pickTool('housing');
    else if (key === brushToolKeys.foraging) pickTool('foraging');
    else if (key === brushToolKeys.eraser) pickTool('eraser');
  });

  return {
    update: refresh,
    setLanguage: (language) => bar.setLanguage(language),
  };
}

function keyStep(radius: number): number {
  return Math.max(Math.round(radius * KEY_RADIUS_STEP), 1);
}

/** True while the Player is writing in a text box: the keys are not for the game then. */
function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && target.type !== 'range';
}
