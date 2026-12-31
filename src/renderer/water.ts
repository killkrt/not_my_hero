import * as THREE from 'three';
import type { Terrain } from '../simulation';
import { groundLookShader } from './groundLook';
import type { GroundLook } from './groundLook';
import type { LightNow } from './lighting';

/** How wide the water is drawn, in metres: it also fills the hollows of the land beyond the map. */
const WIDTH = 8000;

/** The water, as one flat surface at the water level: clear at the shore, dark where it is deep, and full of sky. */
export function buildWaterMesh(terrain: Terrain, look: GroundLook, light: LightNow, seconds: { value: number }): THREE.Mesh {
  const { size, waterLevel } = terrain;
  const geometry = new THREE.PlaneGeometry(WIDTH, WIDTH).rotateX(-Math.PI / 2);
  const fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog) as Record<string, THREE.IUniform>;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...fog,
      ...look.uniforms,
      uZenith: { value: light.zenith },
      uHorizon: { value: light.horizon },
      uLightDirection: { value: light.direction },
      uBeam: { value: light.beam },
      uDarkness: light.darkness,
      uSeconds: seconds,
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      ${groundLookShader}
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uLightDirection;
      uniform vec3 uBeam;
      uniform float uDarkness;
      uniform float uSeconds;
      varying vec3 vWorld;

      void main() {
        vec2 ground = vWorld.xz;
        vec2 uv = ground / uMapSize;
        float isMap = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float depth = mix(3.0, uWaterLevel - groundHeightAt(ground), isMap);

        vec3 toEye = cameraPosition - vWorld;
        float distance = length(toEye);
        toEye /= distance;

        vec2 first = texture2D(uGroundDetail, ground / 23.0 + vec2(0.011, 0.006) * uSeconds).gr - 0.5;
        vec2 second = texture2D(uGroundDetail, ground.yx / 61.0 - vec2(0.004, 0.007) * uSeconds).rg - 0.5;
        float calm = 1.0 / (1.0 + distance * 0.006);
        vec3 normal = normalize(vec3((first + second) * 0.32 * calm, 1.0)).xzy;

        float brightness = mix(1.0, 0.22, uDarkness);
        vec3 shallow = vec3(0.150, 0.270, 0.260);
        vec3 deep = vec3(0.030, 0.110, 0.190);
        vec3 body = mix(shallow, deep, smoothstep(0.1, 3.2, depth)) * brightness;
        body *= 1.0 + (first.y + second.x) * 0.5;

        float facing = max(dot(normal, toEye), 0.0);
        float mirror = 0.05 + 0.75 * pow(1.0 - facing, 4.0);
        vec3 bounced = reflect(-toEye, normal);
        vec3 sky = mix(uHorizon, uZenith, 1.0 - exp(-max(bounced.y, 0.0) * 3.0));
        vec3 color = mix(body, sky * 0.92, mirror);
        color += uBeam * 0.35 * pow(max(dot(bounced, uLightDirection), 0.0), 220.0);

        // A thin line of foam that comes and goes along the shore.
        float wave = sin(uSeconds * 0.7 + (first.x + second.y) * 14.0) * 0.5 + 0.5;
        float foam = isMap * smoothstep(0.20 + 0.10 * wave, 0.04, depth) * smoothstep(-0.02, 0.05, depth);
        color = mix(color, vec3(0.75, 0.80, 0.78) * brightness, foam * 0.55);

        gl_FragColor = vec4(color, max(smoothstep(-0.02, 1.3, depth) * 0.93, max(foam * 0.5, mirror)));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(size / 2, waterLevel, size / 2);
  return mesh;
}
