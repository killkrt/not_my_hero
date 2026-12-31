import * as THREE from 'three';
import { foliagePictures, paintFoliage } from './paintedTextures';
import { sequence } from './random';

/**
 * The shapes of the plants and the material they share. A crown is a dark
 * inside with cards of painted leaves all over it, all lit as one round thing.
 * Each tree also has a plain shape, for when it is far away.
 */

type Triple = readonly [number, number, number];
type Picture = keyof typeof foliagePictures;

/** Puts a plant together, triangle by triangle. */
class PlantShape {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly leafiness: number[] = [];

  /**
   * One corner. `leafy` is 1 for what takes the colour of the plant and moves
   * in the wind, 0 for wood. `shade` is how light it is, or a colour of its own.
   */
  private corner(at: THREE.Vector3, normal: THREE.Vector3, u: number, v: number, shade: number | THREE.Color, leafy: number): void {
    this.positions.push(at.x, at.y, at.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.uvs.push(u, v);
    if (typeof shade === 'number') this.colors.push(shade, shade, shade);
    else this.colors.push(shade.r, shade.g, shade.b);
    this.leafiness.push(leafy);
  }

  /** Any solid in one plain shade per corner. */
  solid(geometry: THREE.BufferGeometry, leafy: number, shadeAt: (at: THREE.Vector3) => number | THREE.Color, lightFrom?: THREE.Vector3): void {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = plain.getAttribute('position');
    const normal = plain.getAttribute('normal');
    const [u, v, width, height] = foliagePictures.solid;
    const at = new THREE.Vector3();
    const facing = new THREE.Vector3();
    for (let index = 0; index < position.count; index++) {
      at.fromBufferAttribute(position, index);
      if (lightFrom) facing.copy(at).sub(lightFrom).normalize();
      else facing.fromBufferAttribute(normal, index);
      this.corner(at, facing, u + width / 2, v + height / 2, shadeAt(at), leafy);
    }
  }

  /**
   * A flat card with a picture on it. `across` and `along` are its half sides.
   * It is lit as if it were part of a ball around `lightFrom`.
   */
  card(picture: Picture, middle: THREE.Vector3, across: THREE.Vector3, along: THREE.Vector3, lightFrom: THREE.Vector3, shadeAt: (at: THREE.Vector3) => number): void {
    const [left, bottom, width, height] = foliagePictures[picture];
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => ({
      at: middle.clone().addScaledVector(across, a).addScaledVector(along, b),
      u: left + width * (0.5 + a * 0.49),
      v: bottom + height * (0.5 + b * 0.49),
    }));
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const { at, u, v } = corners[index];
      this.corner(at, at.clone().sub(lightFrom).normalize(), u, v, shadeAt(at), 1);
    }
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('leafy', new THREE.Float32BufferAttribute(this.leafiness, 1));
    return geometry;
  }
}

const BARK = new THREE.Color(0x5d4630);
const DARK_BARK = new THREE.Color(0x3b2d22);
const UP = new THREE.Vector3(0, 1, 0);

interface Lobe {
  readonly at: Triple;
  readonly radius: number;
}

/** A round crown of leaves: one or more lobes, each with a dark inside under many cards. */
function addCrown(
  shape: PlantShape,
  lobes: readonly Lobe[],
  options: { readonly cards: number; readonly cardSize: number; readonly detail: number; readonly flatness: number; readonly seed: number },
): void {
  const { cards, cardSize, detail, flatness, seed } = options;
  const next = sequence(seed);
  const top = Math.max(...lobes.map(({ at, radius }) => at[1] + radius * flatness));
  const bottom = Math.min(...lobes.map(({ at, radius }) => at[1] - radius * flatness));
  // The light falls on the crown as a whole more than on each lobe.
  const heart = new THREE.Vector3(0, bottom + (top - bottom) * 0.3, 0);
  const heightShade = (at: THREE.Vector3) => (at.y - bottom) / (top - bottom);

  for (const { at, radius } of lobes) {
    const inside = new THREE.IcosahedronGeometry(radius * 0.8, detail).scale(1, flatness, 1).translate(...at);
    shape.solid(inside, 1, (corner) => 0.42 + 0.34 * heightShade(corner), heart);
  }
  const totalArea = lobes.reduce((sum, { radius }) => sum + radius * radius, 0);
  const outwards = new THREE.Vector3();
  const across = new THREE.Vector3();
  const along = new THREE.Vector3();
  for (const { at, radius } of lobes) {
    const middle = new THREE.Vector3(...at);
    const count = Math.round((cards * radius * radius) / totalArea);
    for (let index = 0; index < count; index++) {
      // Spread evenly over the lobe, leaving out what is right underneath.
      const up = 1 - (1.75 * (index + 0.5)) / count;
      const around = index * 2.39996 + next() * 0.6;
      const out = Math.sqrt(1 - up * up);
      outwards.set(out * Math.cos(around), up, out * Math.sin(around));
      const place = middle.clone().addScaledVector(outwards.clone().multiply(new THREE.Vector3(1, flatness, 1)), radius * (0.86 + next() * 0.16));
      // Facing out, but tilted some way of its own, so that the edges stand out.
      outwards.add(new THREE.Vector3(next() - 0.5, next() - 0.2, next() - 0.5).multiplyScalar(1.1)).normalize();
      across.crossVectors(UP, outwards).normalize();
      along.crossVectors(outwards, across);
      const turn = next() * Math.PI * 2;
      const size = (cardSize / 2) * (0.75 + next() * 0.5);
      const a = across.clone().multiplyScalar(Math.cos(turn) * size).addScaledVector(along, Math.sin(turn) * size);
      const b = across.clone().multiplyScalar(-Math.sin(turn) * size).addScaledVector(along, Math.cos(turn) * size);
      const tone = 0.9 + next() * 0.25;
      shape.card('leaves', place, a, b, heart, (corner) => tone * (0.62 + 0.5 * heightShade(corner)));
    }
  }
}

function addTrunk(shape: PlantShape, height: number, radius: number, sides: number, dark: THREE.Color, light: THREE.Color): void {
  const trunk = new THREE.CylinderGeometry(radius * 0.6, radius, height, sides, 1, true).translate(0, height / 2, 0);
  // Darker at the foot, where it meets its own shade.
  shape.solid(trunk, 0, (at) => (at.y < 0.1 ? dark : light));
}

const BROADLEAF_LOBES: readonly Lobe[] = [
  { at: [0, 5.1, 0], radius: 1.9 },
  { at: [1.35, 4.0, 0.5], radius: 1.45 },
  { at: [-1.2, 4.2, 0.75], radius: 1.4 },
  { at: [-0.2, 3.9, -1.35], radius: 1.4 },
];

/** A broad-leaved tree about 7 m tall, in full detail or as plain as can be. */
export function broadleafTree(isNear: boolean): THREE.BufferGeometry {
  const shape = new PlantShape();
  addTrunk(shape, 3.6, 0.36, isNear ? 7 : 3, DARK_BARK, BARK);
  addCrown(shape, isNear ? BROADLEAF_LOBES : [{ at: [0, 4.8, 0], radius: 2.35 }], {
    cards: isNear ? 110 : 16,
    cardSize: isNear ? 1.85 : 2.7,
    detail: isNear ? 1 : 0,
    flatness: 0.85,
    seed: 41,
  });
  return shape.geometry();
}

const FIR_HEIGHT = 9;
const FIR_FOOT = 1.1;
const FIR_RADIUS = 2.15;

/** A fir about 9 m tall, in full detail or as plain as can be. */
export function firTree(isNear: boolean): THREE.BufferGeometry {
  const shape = new PlantShape();
  const next = sequence(53);
  addTrunk(shape, 2.4, 0.3, isNear ? 6 : 3, DARK_BARK, BARK);
  const radiusAt = (height: number) => FIR_RADIUS * (1 - (height - FIR_FOOT) / (FIR_HEIGHT - FIR_FOOT)) ** 0.85;
  const heart = new THREE.Vector3(0, FIR_HEIGHT * 0.28, 0);

  // Skirts of branches, one over the other, with a ragged hem: light at the tips, dark inside.
  const tiers = isNear ? 6 : 5;
  const points = isNear ? 14 : 8;
  for (let tier = 0; tier < tiers; tier++) {
    const foot = FIR_FOOT + ((FIR_HEIGHT - FIR_FOOT) * tier) / tiers;
    const radius = radiusAt(foot) * (isNear ? 0.72 : 1.04);
    const tall = ((FIR_HEIGHT - FIR_FOOT) / tiers) * (tier === tiers - 1 ? 1 : 1.75);
    const skirt = new THREE.ConeGeometry(radius, tall, points, 1, true);
    const position = skirt.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
      if (position.getY(index) > 0) continue;
      const isTip = index % 2 === 0;
      const reach = isTip ? 1.08 : 0.72;
      position.setXYZ(index, position.getX(index) * reach, position.getY(index) + (isTip ? -0.12 : 0.22), position.getZ(index) * reach);
    }
    skirt.rotateY(tier * 0.7).translate(0, foot + tall / 2, 0);
    const tone = 0.62 + 0.3 * (tier / tiers);
    shape.solid(skirt, 1, (at) => (isNear ? 0.5 : 1) * tone * (0.35 + 0.75 * Math.min(Math.hypot(at.x, at.z) / radius, 1)), heart);
  }
  if (!isNear) return shape.geometry();

  const rows = 11;
  for (let row = 0; row < rows; row++) {
    const height = FIR_FOOT + 0.25 + ((FIR_HEIGHT - FIR_FOOT - 0.7) * row) / (rows - 1);
    const radius = radiusAt(height) * 1.12 + 0.12;
    const count = Math.max(7 - Math.floor(row * 0.4), 4);
    for (let index = 0; index < count; index++) {
      const around = ((index + (row % 2) * 0.5 + next() * 0.35) / count) * Math.PI * 2;
      const length = radius * (0.88 + next() * 0.26);
      const droop = 0.5 + next() * 0.22;
      const outwards = new THREE.Vector3(Math.cos(around) * Math.cos(droop), -Math.sin(droop), Math.sin(around) * Math.cos(droop));
      const across = new THREE.Vector3(-Math.sin(around), (next() - 0.5) * 0.5, Math.cos(around)).normalize();
      const start = new THREE.Vector3(0, height + length * 0.42, 0);
      const middle = start.addScaledVector(outwards, length / 2);
      const tone = 0.78 + next() * 0.3 + 0.12 * (row / rows);
      shape.card('branch', middle, across.multiplyScalar(length * 0.42), outwards.multiplyScalar(length / 2), heart, (at) =>
        tone * (0.45 + 0.65 * Math.min(Math.hypot(at.x, at.z) / radius, 1)),
      );
    }
  }
  return shape.geometry();
}

export const BERRY_COLOR = 0xc8281e;
export const BUSH_RADIUS = 1.05;
export const BUSH_MIDDLE = 0.5;
export const BUSH_FLATNESS = 0.72;

/** A berry bush, without its Berries. */
export function berryBush(): THREE.BufferGeometry {
  const shape = new PlantShape();
  addCrown(shape, [{ at: [0, BUSH_MIDDLE, 0], radius: BUSH_RADIUS }], {
    cards: 34,
    cardSize: 0.95,
    detail: 1,
    flatness: BUSH_FLATNESS,
    seed: 67,
  });
  return shape.geometry();
}

/** Leaves and wood: lit softly from all around the crown, and moving a little in the wind. */
export function createPlantMaterial(seconds: { value: number }): THREE.Material {
  const material = new THREE.MeshLambertMaterial({
    map: paintFoliage(),
    vertexColors: true,
    alphaTest: 0.4,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSeconds = seconds;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float leafy;
        uniform float uSeconds;`,
      )
      .replace(
        '#include <color_vertex>',
        `vColor = vec4(color, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor, leafy);
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 standing = instanceMatrix[3].xz;
          float gust = sin(uSeconds * 1.1 + dot(standing, vec2(0.11, 0.07))) + 0.5 * sin(uSeconds * 2.7 + dot(position, vec3(0.9, 0.7, 1.1)) + standing.x);
          transformed.xz += vec2(0.8, 0.6) * gust * 0.012 * position.y * leafy;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      // The cards are lit by the crown they are part of, whichever side of them is seen.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\n vec3 nonPerturbedNormal = normal;')
      // Light goes through leaves: it fades around the crown instead of stopping halfway.
      .replace(
        '#include <lights_lambert_pars_fragment>',
        THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
          'saturate( dot( geometryNormal, directLight.direction ) )',
          'saturate( dot( geometryNormal, directLight.direction ) * 0.72 + 0.28 )',
        ),
      );
  };
  return material;
}
