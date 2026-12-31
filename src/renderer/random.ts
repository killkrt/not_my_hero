/** Fixed "random" numbers for what is looks only. Nothing here is a game fact. */

/** A fixed number in [0, 1) for each id, so that things of the same kind do not all look the same. */
export function variation(id: number, trait = 0): number {
  let h = Math.imul(id + 1 + trait * 7919, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** A row of numbers in [0, 1), always the same for the same start. */
export function sequence(start: number): () => number {
  let index = 0;
  return () => variation(index++, start);
}

/** 0 at `from`, 1 at `to`, smooth in between. `from` may be above `to`. */
export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

function cornerValue(ix: number, iy: number): number {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth hills and hollows in [-1, 1], about one per unit of distance, with smaller ones on them. */
export function hills(x: number, y: number, layers: number): number {
  let sum = 0;
  let total = 0;
  let strength = 1;
  for (let layer = 0; layer < layers; layer++) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = smoothstep(0, 1, x - ix);
    const v = smoothstep(0, 1, y - iy);
    const north = cornerValue(ix, iy) * (1 - u) + cornerValue(ix + 1, iy) * u;
    const south = cornerValue(ix, iy + 1) * (1 - u) + cornerValue(ix + 1, iy + 1) * u;
    sum += ((north * (1 - v) + south * v) * 2 - 1) * strength;
    total += strength;
    strength *= 0.5;
    x = x * 2 + 17.3;
    y = y * 2 + 9.1;
  }
  return sum / total;
}
