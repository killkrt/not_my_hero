import * as THREE from 'three';
import type { Clock } from '../simulation';
import type { CameraView } from './view';

/**
 * The light of the world, following the clock through dawn, day, dusk and
 * night. It holds no game facts: the time of day and the start of the night
 * are read from the clock; only the look of each moment is decided here.
 *
 * A Day starts at sunrise and its night starts at sunset.
 *
 * One light does for both the sun and the moon: at twilight, while neither
 * shines, it moves from the one to the other. So there is one shadow map to
 * draw, by day and by night.
 */
export interface Lighting {
  /** The look of this moment, for whatever does its own shading, like the sky and the water. */
  readonly now: LightNow;
  /** Light the scene for the time the clock shows, with shadows around what the view looks at. */
  sync(clock: Clock, view: CameraView): void;
}

/** The look of the light at one moment of the Day. */
export interface LightNow {
  /** Colour straight up, and at the horizon. The fog has the colour of the horizon. */
  readonly zenith: THREE.Color;
  readonly horizon: THREE.Color;
  /** Colour of the clouds where the light falls on them, and in their own shade. */
  readonly cloudLit: THREE.Color;
  readonly cloudShade: THREE.Color;
  /** Where the sun or the moon stands, as a direction from the ground. */
  readonly direction: THREE.Vector3;
  /** Colour of the sun or the moon, times its strength. */
  readonly beam: THREE.Color;
  /** 0 by day, 1 in the middle of the night. */
  readonly darkness: { value: number };
}

interface Look {
  readonly zenith: THREE.Color;
  readonly horizon: THREE.Color;
  readonly cloudLit: THREE.Color;
  readonly cloudShade: THREE.Color;
  readonly ambientSky: THREE.Color;
  readonly ambientGround: THREE.Color;
  readonly ambient: number;
  readonly beam: THREE.Color;
  readonly strength: number;
  readonly darkness: number;
}

function look(
  [zenith, horizon, cloudLit, cloudShade]: readonly [number, number, number, number],
  [ambientSky, ambientGround, ambient]: readonly [number, number, number],
  [beam, strength]: readonly [number, number],
  darkness: number,
): Look {
  return {
    zenith: new THREE.Color(zenith),
    horizon: new THREE.Color(horizon),
    cloudLit: new THREE.Color(cloudLit),
    cloudShade: new THREE.Color(cloudShade),
    ambientSky: new THREE.Color(ambientSky),
    ambientGround: new THREE.Color(ambientGround),
    ambient,
    beam: new THREE.Color(beam),
    strength,
    darkness,
  };
}

const NIGHT = look([0x0a1430, 0x25365c, 0x3c4d78, 0x1a2747], [0x93a3cc, 0x3a4154, 1.15], [0xbccaf0, 1.25], 1);
const DAWN = look([0x7f9cc4, 0xf3c9a0, 0xffe3c4, 0xc79a9c], [0xe6d2cc, 0x7c6f5a, 2.5], [0xffc694, 3.2], 0.35);
const DAY = look([0x5f93cf, 0xcfdde4, 0xfff6e6, 0xb9c6d8], [0xcfe0f5, 0x77704a, 1.35], [0xffe3b4, 3.3], 0);
const DUSK = look([0x55659a, 0xf0a878, 0xffc79a, 0x9c7288], [0xe2c2bc, 0x74645a, 2.4], [0xffae78, 3.0], 0.45);
/** Between day and night neither the sun nor the moon shines. */
const TWILIGHT = look([0x26335f, 0xa97f86, 0xb58a90, 0x4a4a72], [0xa6a8cc, 0x4a4656, 1.35], [0xc0a0b0, 0], 0.85);

/** How much of a whole Day the light takes to grow from sunrise to full day, and to fade from full day to sunset. */
const SUN_LOW_SHARE = 0.09;
/** How much of a whole Day the sky stays half-lit after sunset and before sunrise. */
const TWILIGHT_SHARE = 0.04;

const MOON_DIRECTION = new THREE.Vector3(-0.45, 0.8, 0.5).normalize();

const SHADOW_MAP_SIZE = 2048;
/** Shadows reach this far around what the view looks at, as a share of its distance from the eye. */
const SHADOW_REACH = 1.15;
const MIN_SHADOW_RADIUS = 36;
const MAX_SHADOW_RADIUS = 260;
/** The reach of the shadows grows in steps by this factor, or their edges would crawl while zooming. */
const SHADOW_RADIUS_STEP = 1.25;
/** How far from the middle of the shadows the light is placed: further than any hill or tree between them. */
const LIGHT_DISTANCE = 400;

export function createLighting(scene: THREE.Scene): Lighting {
  const fog = new THREE.Fog(0xffffff, 200, 2600);
  scene.fog = fog;

  const ambient = new THREE.HemisphereLight();
  const beam = new THREE.DirectionalLight();
  beam.castShadow = true;
  beam.shadow.mapSize.setScalar(SHADOW_MAP_SIZE);
  beam.shadow.radius = 1.6;
  beam.shadow.bias = -0.0006;
  beam.shadow.camera.near = 1;
  beam.shadow.camera.far = LIGHT_DISTANCE * 2;
  scene.add(ambient, beam, beam.target);

  const now: LightNow = {
    zenith: new THREE.Color(),
    horizon: new THREE.Color(),
    cloudLit: new THREE.Color(),
    cloudShade: new THREE.Color(),
    direction: new THREE.Vector3(0, 1, 0),
    beam: new THREE.Color(),
    darkness: { value: 0 },
  };

  function blend(from: Look, to: Look, weight: number): void {
    now.zenith.lerpColors(from.zenith, to.zenith, weight);
    now.horizon.lerpColors(from.horizon, to.horizon, weight);
    now.cloudLit.lerpColors(from.cloudLit, to.cloudLit, weight);
    now.cloudShade.lerpColors(from.cloudShade, to.cloudShade, weight);
    now.darkness.value = THREE.MathUtils.lerp(from.darkness, to.darkness, weight);
    fog.color.copy(now.horizon);
    ambient.color.lerpColors(from.ambientSky, to.ambientSky, weight);
    ambient.groundColor.lerpColors(from.ambientGround, to.ambientGround, weight);
    ambient.intensity = THREE.MathUtils.lerp(from.ambient, to.ambient, weight);
    beam.color.lerpColors(from.beam, to.beam, weight);
    beam.intensity = THREE.MathUtils.lerp(from.strength, to.strength, weight);
    now.beam.copy(beam.color).multiplyScalar(beam.intensity);
  }

  const middle = new THREE.Vector3();
  const across = new THREE.Vector3();
  const upwards = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let shadowRadius = 0;

  /** Lay the shadow map around what the view looks at. */
  function aimShadows({ eye, target }: CameraView): void {
    const distance = Math.hypot(eye.x - target.x, eye.y - target.y, eye.height - target.height);
    const wanted = THREE.MathUtils.clamp(distance * SHADOW_REACH, MIN_SHADOW_RADIUS, MAX_SHADOW_RADIUS);
    const radius = SHADOW_RADIUS_STEP ** Math.ceil(Math.log(wanted) / Math.log(SHADOW_RADIUS_STEP));
    if (radius !== shadowRadius) {
      shadowRadius = radius;
      const { camera } = beam.shadow;
      camera.left = camera.bottom = -radius;
      camera.right = camera.top = radius;
      camera.updateProjectionMatrix();
      beam.shadow.normalBias = (radius / SHADOW_MAP_SIZE) * 2.5;
    }
    // Move by whole texels of the shadow map only, or the edges of the shadows would shimmer as the view moves.
    middle.set(target.x, target.height, target.y);
    across.crossVectors(UP, now.direction).normalize();
    upwards.crossVectors(now.direction, across);
    const texel = (radius * 2) / SHADOW_MAP_SIZE;
    const alongAcross = middle.dot(across);
    const alongUpwards = middle.dot(upwards);
    middle.addScaledVector(across, Math.round(alongAcross / texel) * texel - alongAcross);
    middle.addScaledVector(upwards, Math.round(alongUpwards / texel) * texel - alongUpwards);
    beam.target.position.copy(middle);
    beam.position.copy(middle).addScaledVector(now.direction, LIGHT_DISTANCE);
    // From high up the haze would hide the map, so it starts further away.
    fog.near = 140 + distance * 0.9;
    fog.far = 2300 + distance;
  }

  return {
    now,
    sync({ timeOfDay, nightStart }, view) {
      // The night runs from sunset to sunrise. The light is low at both ends
      // of the daylight, and the sky stays half-lit a little way into the night.
      const sunLow = Math.min(SUN_LOW_SHARE, nightStart / 2);
      const twilight = Math.min(TWILIGHT_SHARE, (1 - nightStart) / 2);
      const moments: ReadonlyArray<readonly [number, Look]> = [
        [0, DAWN],
        [sunLow, DAY],
        [nightStart - sunLow, DAY],
        [nightStart, DUSK],
        [nightStart + twilight / 2, TWILIGHT],
        [nightStart + twilight, NIGHT],
        [1 - twilight, NIGHT],
        [1 - twilight / 2, TWILIGHT],
        [1, DAWN],
      ];
      let index = 0;
      while (index < moments.length - 2 && timeOfDay >= moments[index + 1][0]) index++;
      const [fromTime, from] = moments[index];
      const [toTime, to] = moments[index + 1];
      blend(from, to, toTime > fromTime ? THREE.MathUtils.clamp((timeOfDay - fromTime) / (toTime - fromTime), 0, 1) : 1);

      if (timeOfDay > nightStart + twilight / 2 && timeOfDay < 1 - twilight / 2) {
        now.direction.copy(MOON_DIRECTION);
      } else {
        // The sun rises in the east (x grows eastwards), stands in the south (y, and Three.js z, grow southwards),
        // never very high so that shadows stay long, and sets in the west as the night begins.
        const share = nightStart > 0 && timeOfDay < 1 - twilight ? Math.min(timeOfDay / nightStart, 1) : 0;
        const arc = Math.PI * share;
        now.direction.set(Math.cos(arc), Math.sin(arc) * 0.72 + 0.16, 0.35 + 0.2 * Math.sin(arc)).normalize();
      }
      aimShadows(view);
    },
  };
}
