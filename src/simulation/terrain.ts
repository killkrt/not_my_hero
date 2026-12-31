import type { Terrain } from './state';

/**
 * Height of the ground at a free position, in metres. It blends the heights of
 * the four nearest cell centres, so the ground has no steps between cells.
 * Positions outside the map take the height of the nearest point on its edge.
 */
export function terrainHeightAt(terrain: Terrain, x: number, y: number): number {
  const { size, heights } = terrain;
  const last = size - 1;
  // Heights sit at cell centres, half a metre in from the cell corner.
  const gx = Math.min(Math.max(x - 0.5, 0), last);
  const gy = Math.min(Math.max(y - 0.5, 0), last);
  const cx = Math.min(Math.floor(gx), last - 1);
  const cy = Math.min(Math.floor(gy), last - 1);
  const tx = gx - cx;
  const ty = gy - cy;
  const row = cy * size + cx;
  const north = heights[row] * (1 - tx) + heights[row + 1] * tx;
  const south = heights[row + size] * (1 - tx) + heights[row + size + 1] * tx;
  return north * (1 - ty) + south * ty;
}
