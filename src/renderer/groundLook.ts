import * as THREE from 'three';
import { zoneTypes } from '../simulation';
import type { Terrain, ZoneType } from '../simulation';
import type { GroundFields } from './groundFields';
import { paintGroundDetail } from './paintedTextures';

/** The colour of each Zone Type, on the ground and wherever the HUD names it. */
export const zoneColors: Readonly<Record<ZoneType, number>> = {
  housing: 0xffa424,
  foraging: 0x8f45ff,
};

/** The colour of grass by the water and on the highest hill. */
export const LOW_GRASS = new THREE.Color(0x5f6f3a);
export const HIGH_GRASS = new THREE.Color(0x7f7f48);

function heightsMax(heights: ArrayLike<number>): number {
  let highest = -Infinity;
  for (let cell = 0; cell < heights.length; cell++) if (heights[cell] > highest) highest = heights[cell];
  return highest;
}

/**
 * What the ground looks like at any point: shared by the ground itself and by
 * the grass that grows on it, so that the two cannot be told apart from afar.
 */
export interface GroundLook {
  /** For the uniforms of a material that uses `groundLookShader`. */
  readonly uniforms: Readonly<Record<string, THREE.IUniform>>;
}

export function createGroundLook(terrain: Terrain, fields: GroundFields): GroundLook {
  const { size, heights } = terrain;
  const halves = new Uint16Array(size * size);
  for (let cell = 0; cell < halves.length; cell++) halves[cell] = THREE.DataUtils.toHalfFloat(heights[cell]);
  const heightMap = new THREE.DataTexture(halves, size, size, THREE.RedFormat, THREE.HalfFloatType);
  heightMap.magFilter = heightMap.minFilter = THREE.LinearFilter;
  heightMap.needsUpdate = true;

  const [first, second] = zoneTypes.map((type) => new THREE.Color(zoneColors[type]));
  return {
    uniforms: {
      uGroundFields: { value: fields.texture },
      uGroundDetail: { value: paintGroundDetail() },
      uGroundHeights: { value: heightMap },
      uMapSize: { value: size },
      uWaterLevel: { value: terrain.waterLevel },
      uHighest: { value: heightsMax(heights) - terrain.waterLevel },
      uLowGrass: { value: LOW_GRASS },
      uHighGrass: { value: HIGH_GRASS },
      uZoneColorA: { value: first },
      uZoneColorB: { value: second },
    },
  };
}

/** Put this among the declarations of a shader. Ground positions are in metres: Three.js (x, z). */
export const groundLookShader = /* glsl */ `
  uniform sampler2D uGroundFields;
  uniform sampler2D uGroundDetail;
  uniform highp sampler2D uGroundHeights;
  uniform float uMapSize;
  uniform float uWaterLevel;
  uniform float uHighest;
  uniform vec3 uLowGrass;
  uniform vec3 uHighGrass;
  uniform vec3 uZoneColorA;
  uniform vec3 uZoneColorB;

  /** Zones, bare earth and shade at a point of the ground. Nothing lies on the land beyond the map. */
  vec4 groundFieldsAt(vec2 ground) {
    vec2 uv = ground / uMapSize;
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(uGroundFields, uv) * inside.x * inside.y;
  }

  float groundHeightAt(vec2 ground) {
    return texture2D(uGroundHeights, ground / uMapSize).r;
  }

  /** The tone of grass changes over tens of metres, from cool green to dry gold. \`blotch\` is around 0.5. */
  vec3 grassTone(vec3 grass, float blotch) {
    float dry = smoothstep(0.42, 0.66, blotch);
    return grass * mix(vec3(0.78, 0.92, 0.88), vec3(1.26, 1.10, 0.90), dry);
  }

  /** Trodden earth. \`grain\` and \`blotch\` are around 0.5. */
  vec3 earthTone(float grain, float blotch) {
    return vec3(0.270, 0.165, 0.085) * (0.62 + grain * 0.55 + blotch * 0.35);
  }

  /** The tint of the Zones over a colour of the ground. */
  vec3 zoneTint(vec3 color, vec2 zones, float ragged) {
    float zoned = zones.r + zones.g;
    float fill = smoothstep(0.35, 0.65, zoned + ragged * 0.12);
    float edge = smoothstep(0.2, 0.48, zoned + ragged * 0.08) * (1.0 - smoothstep(0.52, 0.9, zoned));
    vec3 tint = (zones.r * uZoneColorA + zones.g * uZoneColorB) / max(zoned, 0.0001);
    // Not as pure as in the HUD: pure colours turn garish in the coloured light of dusk and night.
    tint = mix(tint, vec3(dot(tint, vec3(0.3, 0.6, 0.1))), 0.12);
    // The strokes of the ground show through the tint.
    vec3 washed = tint * (0.16 + 2.0 * dot(color, vec3(0.3, 0.6, 0.1)));
    color = mix(color, washed, fill * 0.5);
    return mix(color, tint * 0.9, edge * 0.5);
  }
`;
