import * as THREE from 'three';
import type { LightNow } from './lighting';
import { variation } from './random';

/** Thin smoke over the chimneys, in one draw call. The graphics card moves the puffs. */
export interface Smoke {
  readonly object: THREE.Object3D;
  /** The places the smoke comes from, from now on. */
  riseFrom(chimneys: readonly THREE.Vector3[]): void;
}

const PUFFS = 9;

export function createSmoke(light: LightNow, seconds: { value: number }): Smoke {
  const geometry = new THREE.InstancedBufferGeometry();
  const square = new THREE.PlaneGeometry(1, 1);
  geometry.setIndex(square.index);
  geometry.setAttribute('position', square.getAttribute('position'));
  geometry.instanceCount = 0;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSeconds: seconds,
      uCloudLit: { value: light.cloudLit },
      uHorizon: { value: light.horizon },
    },
    vertexShader: /* glsl */ `
      attribute vec3 source;
      attribute float start;
      uniform float uSeconds;
      varying vec2 vAt;
      varying float vAge;
      void main() {
        float age = fract(uSeconds * 0.085 + start);
        vAt = position.xy * 2.0;
        vAge = age;
        vec3 middle = source;
        middle.y += age * 5.5;
        middle.xz += vec2(0.8, 0.6) * age * age * 2.6 + vec2(sin(age * 9.0 + start * 40.0), cos(age * 7.0 + start * 23.0)) * 0.22 * age;
        vec4 seen = viewMatrix * vec4(middle, 1.0);
        seen.xy += position.xy * (0.55 + age * 2.1);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCloudLit;
      uniform vec3 uHorizon;
      varying vec2 vAt;
      varying float vAge;
      void main() {
        float round = smoothstep(1.0, 0.1, length(vAt));
        float alpha = round * smoothstep(0.0, 0.08, vAge) * pow(1.0 - vAge, 1.4) * 0.42;
        gl_FragColor = vec4(mix(uHorizon, uCloudLit, 0.5) * 0.92, alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 5;

  return {
    object,
    riseFrom(chimneys) {
      const count = chimneys.length * PUFFS;
      const sources = new Float32Array(count * 3);
      const starts = new Float32Array(count);
      chimneys.forEach((chimney, index) => {
        for (let puff = 0; puff < PUFFS; puff++) {
          chimney.toArray(sources, (index * PUFFS + puff) * 3);
          starts[index * PUFFS + puff] = puff / PUFFS + variation(index) + variation(puff, index) * 0.05;
        }
      });
      // A new buffer each time: chimneys are few, and rarely change.
      for (const name of ['source', 'start']) geometry.deleteAttribute(name);
      geometry.dispose();
      geometry.setAttribute('source', new THREE.InstancedBufferAttribute(sources, 3));
      geometry.setAttribute('start', new THREE.InstancedBufferAttribute(starts, 1));
      geometry.instanceCount = count;
      object.visible = count > 0;
    },
  };
}
