import * as THREE from 'three';
import type { LightNow } from './lighting';
import { paintClouds } from './paintedTextures';

/** The sky all around: its colours, the clouds, the sun or the moon, and the stars. */
export interface Sky {
  readonly object: THREE.Object3D;
}

/**
 * The sky is drawn behind everything else, and after it, so that it costs
 * nothing where the land hides it. Its colours are the ones on the screen:
 * the horizon has to match the fog.
 */
export function createSky(light: LightNow, seconds: { value: number }): Sky {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: light.zenith },
      uHorizon: { value: light.horizon },
      uCloudLit: { value: light.cloudLit },
      uCloudShade: { value: light.cloudShade },
      uLightDirection: { value: light.direction },
      uBeam: { value: light.beam },
      uDarkness: light.darkness,
      uSeconds: seconds,
      uClouds: { value: paintClouds() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        // Turn with the camera, but never come nearer; and stay at the far end of the depth range.
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform vec3 uLightDirection;
      uniform vec3 uBeam;
      uniform float uDarkness;
      uniform float uSeconds;
      uniform sampler2D uClouds;
      varying vec3 vDirection;

      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }

      void main() {
        vec3 direction = normalize(vDirection);
        float up = max(direction.y, 0.0);
        vec3 color = mix(uHorizon, uZenith, 1.0 - exp(-up * 4.2));

        float toLight = max(dot(direction, uLightDirection), 0.0);
        vec3 glow = uBeam / max(max(uBeam.r, max(uBeam.g, uBeam.b)), 0.001) * min(length(uBeam), 1.0);
        color += glow * (pow(toLight, 6.0) * 0.10 + pow(toLight, 60.0) * 0.18) * (1.0 - 0.6 * uDarkness);

        if (uDarkness > 0.5 && up > 0.02) {
          vec3 cell = floor(direction * 190.0);
          float star = step(0.9965, hash(cell)) * smoothstep(0.5, 0.1, length(fract(direction * 190.0) - 0.5));
          color += star * (uDarkness - 0.5) * 1.6 * smoothstep(0.02, 0.25, up);
        }

        color += glow * smoothstep(0.99955, 0.9998, toLight) * 0.9;

        // One strip of clouds around the horizon, drifting slowly.
        float height = (direction.y + 0.015) / 0.42;
        if (height > 0.0 && height < 1.0) {
          float around = atan(direction.z, direction.x) / 6.2831853;
          // The seam of the angle would pick the smallest mipmap: choose the level here.
          vec4 cloud = textureLod(uClouds, vec2(around * 2.0 + uSeconds * 0.0004, height), 0.0);
          float lit = cloud.a > 0.001 ? cloud.r / cloud.a : 0.0;
          vec3 cloudColor = mix(uCloudShade, uCloudLit, lit) + glow * pow(toLight, 8.0) * 0.12;
          // Low clouds fade into the haze.
          cloudColor = mix(uHorizon, cloudColor, smoothstep(0.0, 0.3, height));
          color = mix(color, cloudColor, cloud.a * smoothstep(1.0, 0.8, height) * 0.95);
        }

        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const object = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  object.frustumCulled = false;
  // After everything solid.
  object.renderOrder = 100;
  return { object };
}
