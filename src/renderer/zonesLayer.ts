import * as THREE from 'three';
import { zoneCodes } from '../simulation';
import type { Terrain, WorldState, ZoneType } from '../simulation';

/** The colour of each Zone Type, on the ground and wherever the HUD names it. */
export const zoneColors: Readonly<Record<ZoneType, number>> = {
  housing: 0xffa424,
  foraging: 0x8f45ff,
};

/**
 * Zones as soft-edged tints on the ground.
 *
 * The Zone field is a grid of 1 m cells, but the cells must not show (ADR
 * 0001). So the field goes to the graphics card as a small picture, and the
 * shader blurs it over a few metres before turning it into a tint: the edge
 * of a Zone comes out round and soft.
 *
 * The tint is a second skin on the terrain's own geometry, lit like the
 * terrain, so it follows the light of the day.
 */
export interface ZonesLayer {
  readonly object: THREE.Object3D;
  /** Make the tints match the Zone field in the state. */
  sync(state: WorldState): void;
}

/** How strongly a Zone tints the ground: 0 leaves the ground as it is, 1 hides it. */
const FILL_STRENGTH = 0.5;
/** Extra strength along the edge of a Zone, so its outline reads from afar. */
const EDGE_STRENGTH = 0.36;

export function createZonesLayer(terrainGeometry: THREE.BufferGeometry, terrain: Terrain): ZonesLayer {
  const { size, waterLevel } = terrain;

  // One texel per cell. Red is 255 where the cell is Housing, green where it is Foraging.
  const texels = new Uint8Array(size * size * 2);
  const texture = new THREE.DataTexture(texels, size, size, THREE.RGFormat, THREE.UnsignedByteType);
  texture.unpackAlignment = 1;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  const uniforms = {
    uZoneMap: { value: texture },
    uZoneMapSize: { value: size },
    uZoneWaterLevel: { value: waterLevel },
    uHousingColor: { value: new THREE.Color(zoneColors.housing) },
    uForagingColor: { value: new THREE.Color(zoneColors.foraging) },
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
        uniform float uZoneMapSize;
        varying vec2 vZoneUv;
        varying float vZoneHeight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // The terrain mesh is in world metres: (x, z) is the ground position, y the height.
        vZoneUv = position.xz / uZoneMapSize;
        vZoneHeight = position.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uZoneMap;
        uniform float uZoneMapSize;
        uniform float uZoneWaterLevel;
        uniform vec3 uHousingColor;
        uniform vec3 uForagingColor;
        varying vec2 vZoneUv;
        varying float vZoneHeight;`,
      )
      .replace(
        '#include <color_fragment>',
        `// Blur the Zone field over a few metres, so that single cells never show.
        vec2 zoneShare = vec2(0.0);
        float zoneWeight = 0.0;
        for (int j = -2; j <= 2; j++) {
          for (int i = -2; i <= 2; i++) {
            float weight = exp(-float(i * i + j * j) / 3.0);
            vec2 offset = vec2(float(i), float(j)) * (1.25 / uZoneMapSize);
            zoneShare += weight * texture2D(uZoneMap, vZoneUv + offset).rg;
            zoneWeight += weight;
          }
        }
        zoneShare /= zoneWeight;
        float zoned = zoneShare.r + zoneShare.g;

        float zoneFill = smoothstep(0.3, 0.7, zoned);
        float zoneEdge = smoothstep(0.25, 0.5, zoned) * (1.0 - smoothstep(0.5, 0.85, zoned));
        float zoneAlpha = zoneFill * ${FILL_STRENGTH.toFixed(3)} + zoneEdge * ${EDGE_STRENGTH.toFixed(3)};
        // Zones never cover water: fade the tint out where the ground goes under.
        zoneAlpha *= smoothstep(uZoneWaterLevel - 0.15, uZoneWaterLevel + 0.1, vZoneHeight);
        if (zoneAlpha < 0.004) discard;

        vec3 zoneColor = (zoneShare.r * uHousingColor + zoneShare.g * uForagingColor) / max(zoned, 0.0001);
        diffuseColor = vec4(zoneColor, zoneAlpha);`,
      );
  };

  const object = new THREE.Mesh(terrainGeometry, material);
  // Before the water, which is see-through too: a tint on the shore must not paint over it.
  object.renderOrder = -1;

  // What is on screen now. The picture is only redrawn when the Zone field changes.
  let drawnRevision = 0;

  return {
    object,
    sync(state) {
      const { cells, revision } = state.zones;
      if (revision === drawnRevision) return;
      drawnRevision = revision;

      for (let cell = 0; cell < cells.length; cell++) {
        const code = cells[cell];
        texels[cell * 2] = code === zoneCodes.housing ? 255 : 0;
        texels[cell * 2 + 1] = code === zoneCodes.foraging ? 255 : 0;
      }
      texture.needsUpdate = true;
    },
  };
}
