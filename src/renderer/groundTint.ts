import * as THREE from 'three';
import type { Terrain } from '../simulation';

/**
 * A soft-edged tint on the ground, drawn from a field of the hidden grid.
 *
 * The field is a grid of 1 m cells, but the cells must not show (ADR 0001).
 * So the field goes to the graphics card as a small picture, one texel per
 * cell, and the shader blurs it over a few metres before turning it into a
 * tint: the edge comes out round and soft.
 *
 * The tint is a second skin on the terrain's own geometry, lit like the
 * terrain, so it follows the light of the day. It fades out where the ground
 * goes under water.
 *
 * Each field that tints the ground (Zones, Trails) makes its own tint with
 * `createGroundTint`. Several can lie on the same ground: give each its own
 * `renderOrder`, the lower one is drawn first and ends up underneath.
 */
export interface GroundTint {
  readonly object: THREE.Object3D;
  /**
   * The picture: one byte per cell and per colour, row by row, so the byte of
   * cell `c` and colour `k` is `texels[c * colors.length + k]`. 0 leaves the
   * ground as it is, 255 tints it fully with that colour. Write here, then
   * call `changed()`.
   */
  readonly texels: Uint8Array;
  /** Send the picture to the graphics card again after `texels` changed. */
  changed(): void;
}

export interface GroundTintOptions {
  /** One or two colours, as 0xRRGGBB. The picture has one byte per cell for each. */
  readonly colors: readonly number[];
  /** How strongly the tint colours the ground: 0 leaves the ground as it is, 1 hides it. */
  readonly fillStrength: number;
  /** Extra strength along the edge of the tinted area, so its outline reads from afar. */
  readonly edgeStrength: number;
  /**
   * How far apart the samples of the blur are, in metres; the blur reaches
   * about twice as far. 1.25 if left out, which suits wide areas; a thin line
   * needs less, or it is blurred away.
   */
  readonly blurSpacing?: number;
  /**
   * How much of the blurred field it takes for the tint to begin to show and
   * to be at its full strength, from 0 to 1. Close together they give an area
   * a firm outline; far apart they let the tint follow the values of the field.
   */
  readonly showFrom?: number;
  readonly fullFrom?: number;
  /**
   * Where the tint comes among the see-through things. Keep it below 0: the
   * water is at 0, and a tint on the shore must not paint over it.
   */
  readonly renderOrder: number;
}

export function createGroundTint(
  terrainGeometry: THREE.BufferGeometry,
  terrain: Terrain,
  options: GroundTintOptions,
): GroundTint {
  const { size, waterLevel } = terrain;
  const { colors, fillStrength, edgeStrength, blurSpacing = 1.25, showFrom = 0.3, fullFrom = 0.7 } = options;
  if (colors.length < 1 || colors.length > 2) throw new Error('A ground tint has one or two colours.');

  const texels = new Uint8Array(size * size * colors.length);
  const format = colors.length === 1 ? THREE.RedFormat : THREE.RGFormat;
  const texture = new THREE.DataTexture(texels, size, size, format, THREE.UnsignedByteType);
  texture.unpackAlignment = 1;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  const uniforms = {
    uTintMap: { value: texture },
    uTintMapSize: { value: size },
    uTintWaterLevel: { value: waterLevel },
    uTintColorA: { value: new THREE.Color(colors[0]) },
    // With one colour the picture has no second byte: its share is always 0.
    uTintColorB: { value: new THREE.Color(colors[1] ?? colors[0]) },
  };

  const material = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    // The tint lies exactly on the terrain; this keeps it from flickering against it.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTintMapSize;
        varying vec2 vTintUv;
        varying float vTintHeight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // The terrain mesh is in world metres: (x, z) is the ground position, y the height.
        vTintUv = position.xz / uTintMapSize;
        vTintHeight = position.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTintMap;
        uniform float uTintMapSize;
        uniform float uTintWaterLevel;
        uniform vec3 uTintColorA;
        uniform vec3 uTintColorB;
        varying vec2 vTintUv;
        varying float vTintHeight;`,
      )
      .replace(
        '#include <color_fragment>',
        `// Blur the field over a few metres, so that single cells never show.
        vec2 tintShare = vec2(0.0);
        float tintWeight = 0.0;
        for (int j = -2; j <= 2; j++) {
          for (int i = -2; i <= 2; i++) {
            float weight = exp(-float(i * i + j * j) / 3.0);
            vec2 offset = vec2(float(i), float(j)) * (${blurSpacing.toFixed(3)} / uTintMapSize);
            tintShare += weight * texture2D(uTintMap, vTintUv + offset).rg;
            tintWeight += weight;
          }
        }
        tintShare /= tintWeight;
        float tinted = tintShare.r + tintShare.g;

        float tintFill = smoothstep(${showFrom.toFixed(3)}, ${fullFrom.toFixed(3)}, tinted);
        float tintEdge = smoothstep(0.25, 0.5, tinted) * (1.0 - smoothstep(0.5, 0.85, tinted));
        float tintAlpha = tintFill * ${fillStrength.toFixed(3)} + tintEdge * ${edgeStrength.toFixed(3)};
        // Fade the tint out where the ground goes under water.
        tintAlpha *= smoothstep(uTintWaterLevel - 0.15, uTintWaterLevel + 0.1, vTintHeight);
        if (tintAlpha < 0.004) discard;

        vec3 tintColor = (tintShare.r * uTintColorA + tintShare.g * uTintColorB) / max(tinted, 0.0001);
        diffuseColor = vec4(tintColor, tintAlpha);`,
      );
  };
  // Tints with different numbers need different shaders.
  const cacheKey = ['ground-tint', fillStrength, edgeStrength, blurSpacing, showFrom, fullFrom].join(' ');
  material.customProgramCacheKey = () => cacheKey;

  const object = new THREE.Mesh(terrainGeometry, material);
  object.renderOrder = options.renderOrder;

  return {
    object,
    texels,
    changed() {
      texture.needsUpdate = true;
    },
  };
}
