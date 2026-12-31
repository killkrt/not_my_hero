import * as THREE from 'three';
import type { Terrain } from '../simulation';

/**
 * What lies on the ground, as one soft picture of the whole map: Zones, bare
 * earth and the shade under the trees.
 *
 * These are fields of the hidden grid, with 1 m cells, but the cells must not
 * show (ADR 0001). So each field is written into one colour of a picture, one
 * texel per cell, and the graphics card blurs it over a few metres whenever it
 * changes. The ground and the grass then only have to look the picture up,
 * once, however many fields there are.
 */
export interface GroundFields {
  /**
   * The picture before the blur: four bytes per cell, row by row, one for each
   * field, from 0 to 255. Write at `cell * 4 + field`, then call `changed()`.
   */
  readonly texels: Uint8Array;
  /** The blurred picture, for `groundFieldsShader`. */
  readonly texture: THREE.Texture;
  /** Blur the picture again before the next frame. */
  changed(): void;
  /** Do so, if anything changed. Call it once per frame, before drawing. */
  update(webgl: THREE.WebGLRenderer): void;
}

/** Which colour of the picture each field has. */
export const HOUSING_FIELD = 0;
export const FORAGING_FIELD = 1;
export const EARTH_FIELD = 2;
export const SHADE_FIELD = 3;
export const FIELD_COUNT = 4;

/** How far apart the samples of the blur are, in metres; it reaches twice as far. A thin Trail needs less, or it is blurred away. */
const WIDE_SPACING = 1.25;
const NARROW_SPACING = 0.6;

export function createGroundFields({ size }: Terrain): GroundFields {
  const texels = new Uint8Array(size * size * FIELD_COUNT);
  const sharp = new THREE.DataTexture(texels, size, size, THREE.RGBAFormat);
  sharp.magFilter = THREE.LinearFilter;
  sharp.minFilter = THREE.LinearFilter;
  sharp.needsUpdate = true;

  const blurred = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true });
  blurred.texture.minFilter = THREE.LinearMipmapLinearFilter;
  blurred.texture.anisotropy = 4;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blur = new THREE.ShaderMaterial({
    uniforms: { uSharp: { value: sharp }, uTexel: { value: 1 / size } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSharp;
      uniform float uTexel;
      varying vec2 vUv;
      void main() {
        vec4 sum = vec4(0.0);
        float total = 0.0;
        for (int j = -2; j <= 2; j++) {
          for (int i = -2; i <= 2; i++) {
            float weight = exp(-float(i * i + j * j) / 3.0);
            vec2 offset = vec2(float(i), float(j)) * uTexel;
            sum.rga += weight * texture2D(uSharp, vUv + offset * ${WIDE_SPACING.toFixed(2)}).rga;
            sum.b += weight * texture2D(uSharp, vUv + offset * ${NARROW_SPACING.toFixed(2)}).b;
            total += weight;
          }
        }
        gl_FragColor = sum / total;
      }`,
    // All four colours are numbers of their own: nothing is see-through.
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur));

  let hasChanged = true;
  return {
    texels,
    texture: blurred.texture,
    changed() {
      hasChanged = true;
    },
    update(webgl) {
      if (!hasChanged) return;
      hasChanged = false;
      sharp.needsUpdate = true;
      webgl.setRenderTarget(blurred);
      webgl.render(scene, camera);
      webgl.setRenderTarget(null);
    },
  };
}
