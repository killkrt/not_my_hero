/**
 * Seeded gradient noise. It uses only integer hashing and plain arithmetic
 * (no trigonometry), so a seed gives the same values on every machine.
 */

const DIAGONAL = Math.SQRT1_2;
const GRADIENTS_X = [1, -1, 0, 0, DIAGONAL, -DIAGONAL, DIAGONAL, -DIAGONAL];
const GRADIENTS_Y = [0, 0, 1, -1, DIAGONAL, DIAGONAL, -DIAGONAL, -DIAGONAL];

function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function cornerInfluence(ix: number, iy: number, dx: number, dy: number, seed: number): number {
  const gradient = hash(ix, iy, seed) & 7;
  return GRADIENTS_X[gradient] * dx + GRADIENTS_Y[gradient] * dy;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth noise, roughly in [-1, 1], with one feature per unit of distance. */
export function gradientNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const dx = x - ix;
  const dy = y - iy;
  const u = fade(dx);
  const v = fade(dy);
  const top =
    cornerInfluence(ix, iy, dx, dy, seed) * (1 - u) + cornerInfluence(ix + 1, iy, dx - 1, dy, seed) * u;
  const bottom =
    cornerInfluence(ix, iy + 1, dx, dy - 1, seed) * (1 - u) +
    cornerInfluence(ix + 1, iy + 1, dx - 1, dy - 1, seed) * u;
  return (top * (1 - v) + bottom * v) * Math.SQRT2;
}

/**
 * Several layers of noise, each half as wide and half as strong as the one
 * before. Roughly in [-1, 1].
 */
export function layeredNoise(x: number, y: number, seed: number, layers: number): number {
  let sum = 0;
  let strength = 1;
  let total = 0;
  let frequency = 1;
  for (let layer = 0; layer < layers; layer++) {
    sum += gradientNoise(x * frequency, y * frequency, (seed + layer * 0x9e3779b9) >>> 0) * strength;
    total += strength;
    strength *= 0.5;
    frequency *= 2;
  }
  return sum / total;
}
