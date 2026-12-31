import * as THREE from 'three';
import { sequence } from './random';

/**
 * Textures painted when the game starts, stroke by stroke, so that surfaces
 * look brushed by hand. There are no image files to load.
 */

type Brush = CanvasRenderingContext2D;

export function canvasOf(width: number, height: number): Brush {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const brush = canvas.getContext('2d', { willReadFrequently: true });
  if (!brush) throw new Error('This browser cannot paint textures.');
  return brush;
}

/** A shade of grey from 0 (black) to 1 (white), see-through as told. */
export function grey(value: number, alpha = 1): string {
  const level = Math.round(Math.min(Math.max(value, 0), 1) * 255);
  return `rgba(${level},${level},${level},${alpha})`;
}

/** Call `paint` where a stroke at (x, y) goes, and again on the other side where it runs over the edge. */
function tiled(size: number, reach: number, x: number, y: number, paint: (x: number, y: number) => void): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px > -reach && py > -reach && px < size + reach && py < size + reach) paint(px, py);
    }
  }
}

/**
 * The detail of the ground, in one picture that repeats: strokes of grass in
 * red, soft blotches in green, grains and pebbles in blue. Each is a shade
 * around the middle grey, which leaves the colour of the ground as it is.
 */
export function paintGroundDetail(): THREE.Texture {
  const size = 512;
  const next = sequence(11);

  const grass = canvasOf(size, size);
  grass.fillStyle = grey(0.5);
  grass.fillRect(0, 0, size, size);
  grass.lineCap = 'round';
  for (let stroke = 0; stroke < 9000; stroke++) {
    const length = 5 + next() * 13;
    const lean = (next() - 0.5) * 9;
    const bend = (next() - 0.5) * 5;
    grass.strokeStyle = grey(0.5 + (next() - 0.5) * 0.9, 0.35);
    grass.lineWidth = 0.8 + next() * 1.8;
    tiled(size, 20, next() * size, next() * size, (x, y) => {
      grass.beginPath();
      grass.moveTo(x, y);
      grass.quadraticCurveTo(x + bend, y - length / 2, x + lean, y - length);
      grass.stroke();
    });
  }

  const blotches = canvasOf(size, size);
  blotches.fillStyle = grey(0.5);
  blotches.fillRect(0, 0, size, size);
  for (let blotch = 0; blotch < 420; blotch++) {
    const radius = 18 + next() * 70;
    const shade = next() < 0.5 ? 0 : 1;
    const alpha = 0.05 + next() * 0.09;
    tiled(size, radius, next() * size, next() * size, (x, y) => {
      const fade = blotches.createRadialGradient(x, y, 0, x, y, radius);
      fade.addColorStop(0, grey(shade, alpha));
      fade.addColorStop(1, grey(shade, 0));
      blotches.fillStyle = fade;
      blotches.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    });
  }

  const grains = canvasOf(size, size);
  grains.fillStyle = grey(0.5);
  grains.fillRect(0, 0, size, size);
  for (let grain = 0; grain < 5200; grain++) {
    const radius = next() < 0.06 ? 3 + next() * 5 : 0.7 + next() * 2;
    const shade = 0.5 + (next() - 0.5) * 0.8;
    const turn = next() * Math.PI;
    tiled(size, 12, next() * size, next() * size, (x, y) => {
      grains.fillStyle = grey(0.18, 0.3);
      grains.beginPath();
      grains.ellipse(x + 0.6, y + 1, radius, radius * 0.7, turn, 0, Math.PI * 2);
      grains.fill();
      grains.fillStyle = grey(shade, 0.6);
      grains.beginPath();
      grains.ellipse(x, y, radius, radius * 0.65, turn, 0, Math.PI * 2);
      grains.fill();
    });
  }

  const channels = [grass, blotches, grains].map((brush) => brush.getImageData(0, 0, size, size).data);
  const texels = new Uint8Array(size * size * 4);
  for (let texel = 0; texel < size * size; texel++) {
    for (let channel = 0; channel < 3; channel++) texels[texel * 4 + channel] = channels[channel][texel * 4];
    texels[texel * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(texels, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The clouds all around the horizon, as one strip that closes on itself: how
 * much cloud there is in alpha, and how much light falls on it in red.
 */
export function paintClouds(): THREE.Texture {
  const width = 2048;
  const height = 512;
  const next = sequence(23);
  const brush = canvasOf(width, height);

  const puff = (x: number, y: number, radius: number, light: number, alpha: number) => {
    for (const shifted of [x - width, x, x + width]) {
      if (shifted < -radius || shifted > width + radius) continue;
      const fade = brush.createRadialGradient(shifted, y, radius * 0.15, shifted, y, radius);
      fade.addColorStop(0, grey(light, alpha));
      fade.addColorStop(0.6, grey(light, alpha * 0.65));
      fade.addColorStop(1, grey(light, 0));
      brush.fillStyle = fade;
      brush.fillRect(shifted - radius, y - radius, radius * 2, radius * 2);
    }
  };

  // Heaps with flat feet: shaded puffs first, then lit ones towards the top left.
  for (let heap = 0; heap < 15; heap++) {
    const middle = ((heap + next() * 0.8) / 15) * width;
    const isTall = next() < 0.4;
    const span = 70 + next() * (isTall ? 110 : 150);
    const rise = isTall ? 110 + next() * 130 : 30 + next() * 50;
    const foot = height - 60 - next() * 60;
    const puffs = 110;
    for (const pass of [0, 1, 2]) {
      for (let index = 0; index < puffs; index++) {
        const along = next() * 2 - 1;
        const dome = Math.sqrt(1 - along * along) * (0.65 + 0.35 * Math.cos(along * 7 + heap));
        const up = next() * dome * rise;
        const radius = (9 + next() * 21) * (isTall ? 1.15 : 0.85) * (1 - 0.35 * (up / (rise + 1)));
        const light = pass === 0 ? 0.1 + 0.25 * (up / rise) : pass === 1 ? 0.4 + 0.45 * (up / rise) : 0.95;
        const lift = pass * radius * 0.35;
        if (pass === 2 && up < dome * rise * 0.45) continue;
        puff(middle + along * span - pass * 6, foot - up - lift, radius * (pass === 2 ? 0.85 : 1), light, pass === 2 ? 0.24 : 0.36);
      }
    }
  }
  // Thin streaks higher up.
  for (let streak = 0; streak < 34; streak++) {
    const x = next() * width;
    const y = 30 + next() * 240;
    const length = 60 + next() * 160;
    for (let index = 0; index < 16; index++) {
      puff(x + (next() - 0.5) * length * 2, y + (next() - 0.5) * 10, 8 + next() * 16, 0.85, 0.07);
    }
  }

  const texture = new THREE.CanvasTexture(brush.canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.premultiplyAlpha = true;
  return texture;
}

/**
 * Where each picture is in the foliage texture, as x, y, width and height from
 * 0 to 1, with y going up. `solid` is one plain white patch, for bark and for
 * the dark inside of a crown.
 */
export const foliagePictures = {
  leaves: [0, 0.5, 0.5, 0.5],
  branch: [0.5, 0.5, 0.5, 0.5],
  solid: [0.625, 0.125, 0.25, 0.25],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Leaves and needles on clear ground, in shades of grey: the colour comes from the plant. */
export function paintFoliage(): THREE.Texture {
  const size = 1024;
  const half = size / 2;
  const next = sequence(37);
  const brush = canvasOf(size, size);

  /** One pointed leaf, from its stalk at (x, y) out along `turn`. */
  const leaf = (x: number, y: number, turn: number, length: number, width: number, shade: number) => {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    brush.fillStyle = grey(shade);
    brush.beginPath();
    brush.moveTo(x, y);
    brush.quadraticCurveTo(x + (cos * length) / 2 - sin * width, y + (sin * length) / 2 + cos * width, x + cos * length, y + sin * length);
    brush.quadraticCurveTo(x + (cos * length) / 2 + sin * width, y + (sin * length) / 2 - cos * width, x, y);
    brush.fill();
  };

  // A clump of leaves, darker at the back: the upper left quarter.
  for (let index = 0; index < 460; index++) {
    const share = index / 460;
    const out = Math.sqrt(next()) * half * 0.38;
    const around = next() * Math.PI * 2;
    const x = half / 2 + Math.cos(around) * out;
    const y = half / 2 + Math.sin(around) * out;
    leaf(x, y, around + (next() - 0.5) * 1.8, 20 + next() * 22, 9 + next() * 7, 0.62 + share * 0.26 + next() * 0.12);
  }

  // A fir branch seen from above, its stalk at the bottom: the upper right quarter.
  for (let pass = 0; pass < 2; pass++) {
    for (let index = 0; index < 60; index++) {
      const share = index / 60;
      const y = half * (0.97 - share * 0.88);
      const reach = half * 0.42 * (1 - share * 0.8) * (0.7 + 0.45 * Math.abs(Math.sin(index * 1.9)));
      for (const side of [-1, 1]) {
        const turn = -Math.PI / 2 + side * (1.0 - share * 0.45 + (next() - 0.5) * 0.3);
        const shade = (pass === 0 ? 0.42 : 0.68) + share * 0.2 + next() * 0.12;
        leaf(half * 1.5 + side * 2, y, turn, reach * (pass === 0 ? 1.05 : 0.85), 9 + next() * 5, shade);
      }
    }
  }
  leaf(half * 1.5, half * 0.3, -Math.PI / 2, half * 0.28, 16, 0.95);

  brush.fillStyle = grey(1);
  brush.fillRect(half, half, half, half);

  // The canvas counts rows from the top, the texture from the bottom.
  const drawn = brush.getImageData(0, 0, size, size).data;
  const texels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const from = ((size - 1 - row) * size + column) * 4;
      const to = (row * size + column) * 4;
      const alpha = drawn[from + 3];
      // Where nothing is drawn, grey instead of black, or the edges of the leaves would come out dark.
      texels[to] = texels[to + 1] = texels[to + 2] = alpha > 8 ? drawn[from] : 165;
      texels[to + 3] = alpha;
    }
  }
  const texture = new THREE.DataTexture(texels, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

/** What a Building is made of. The order is the one of the layers in the texture. */
export const surfaces = ['plain', 'planks', 'tiles', 'plaster', 'stone', 'glass'] as const;
export type Surface = (typeof surfaces)[number];
/** How wide and high one layer of the texture is on a Building, in metres. */
export const SURFACE_METRES = 2;

/** The surfaces of the Buildings, each a picture that repeats, in shades of grey: the colour comes from the part. */
export function paintSurfaces(): THREE.Texture {
  const size = 256;
  const next = sequence(71);
  const texels = new Uint8Array(size * size * 4 * surfaces.length);

  /** Uneven tones all over a picture. */
  const stain = (brush: Brush, count: number, strength: number) => {
    for (let index = 0; index < count; index++) {
      const radius = 8 + next() * 40;
      const color = grey(next() < 0.6 ? 0 : 1, next() * strength);
      tiled(size, radius, next() * size, next() * size, (x, y) => {
        brush.fillStyle = color;
        brush.beginPath();
        brush.ellipse(x, y, radius, radius * 0.6, 0, 0, Math.PI * 2);
        brush.fill();
      });
    }
  };

  const painters: Record<Surface, (brush: Brush) => void> = {
    plain: (brush) => stain(brush, 30, 0.05),
    planks: (brush) => {
      const plank = size / 8;
      for (let row = 0; row < 8; row++) {
        brush.fillStyle = grey(0.7 + next() * 0.24);
        brush.fillRect(0, row * plank, size, plank);
        for (let line = 0; line < 7; line++) {
          brush.fillStyle = grey(0.35, 0.12 + next() * 0.16);
          brush.fillRect(0, row * plank + 3 + next() * (plank - 6), size, 1 + next());
        }
        brush.fillStyle = grey(0.18, 0.85);
        brush.fillRect(0, row * plank, size, 3);
        brush.fillRect(next() * size, row * plank, 3, plank);
      }
    },
    // One row of tiles covers the whole height: the courses of a roof are parts of their own.
    tiles: (brush) => {
      const tile = size / 8;
      for (let column = 0; column < 8; column++) {
        const tone = 0.66 + next() * 0.34;
        const round = brush.createLinearGradient(column * tile, 0, (column + 1) * tile, 0);
        round.addColorStop(0, grey(tone * 0.42));
        round.addColorStop(0.25, grey(tone * 0.95));
        round.addColorStop(0.6, grey(tone));
        round.addColorStop(1, grey(tone * 0.5));
        brush.fillStyle = round;
        brush.fillRect(column * tile, 0, tile, size);
      }
      stain(brush, 24, 0.1);
    },
    plaster: (brush) => {
      brush.fillStyle = grey(0.9);
      brush.fillRect(0, 0, size, size);
      stain(brush, 110, 0.09);
      brush.strokeStyle = grey(0.4, 0.35);
      for (let crack = 0; crack < 7; crack++) {
        let x = next() * size;
        let y = next() * size;
        brush.beginPath();
        brush.moveTo(x, y);
        for (let bend = 0; bend < 5; bend++) brush.lineTo((x += (next() - 0.5) * 34), (y += next() * 18));
        brush.stroke();
      }
    },
    stone: (brush) => {
      brush.fillStyle = grey(0.34);
      brush.fillRect(0, 0, size, size);
      const rows = 6;
      const height = size / rows;
      for (let row = 0; row < rows; row++) {
        const shift = next() * 50;
        const cuts = [0, 46, 88, 138, 176, 222, 256];
        for (let index = 0; index < cuts.length - 1; index++) {
          const width = cuts[index + 1] - cuts[index];
          const tone = grey(0.62 + next() * 0.36);
          for (const wrapped of [-size, 0]) {
            brush.fillStyle = tone;
            brush.beginPath();
            brush.roundRect(cuts[index] + shift + wrapped + 2, row * height + 2, width - 4, height - 4, 10);
            brush.fill();
          }
        }
      }
      stain(brush, 40, 0.07);
    },
    glass: (brush) => {
      brush.fillStyle = grey(0.85);
      brush.fillRect(0, 0, size, size);
    },
  };

  surfaces.forEach((surface, layer) => {
    const brush = canvasOf(size, size);
    brush.fillStyle = grey(0.92);
    brush.fillRect(0, 0, size, size);
    painters[surface](brush);
    texels.set(brush.getImageData(0, 0, size, size).data, layer * size * size * 4);
  });
  const texture = new THREE.DataArrayTexture(texels, size, size, surfaces.length);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
