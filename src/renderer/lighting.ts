import * as THREE from 'three';
import type { Clock } from '../simulation';

/**
 * The light of the world, following the clock through dawn, day, dusk and
 * night. It holds no game facts: the time of day and the start of the night
 * are read from the clock; only the look of each moment is decided here.
 *
 * A Day starts at sunrise and its night starts at sunset.
 */
export interface Lighting {
  /** Light the scene for the time the clock shows. */
  sync(clock: Clock): void;
}

/** The look of the light at one moment of the Day. */
interface Look {
  readonly sky: THREE.Color;
  readonly ambientSky: THREE.Color;
  readonly ambientGround: THREE.Color;
  readonly ambient: number;
  readonly sunColor: THREE.Color;
  readonly sun: number;
  readonly moon: number;
}

function look(
  sky: number,
  ambientSky: number,
  ambientGround: number,
  ambient: number,
  sunColor: number,
  sun: number,
  moon: number,
): Look {
  return {
    sky: new THREE.Color(sky),
    ambientSky: new THREE.Color(ambientSky),
    ambientGround: new THREE.Color(ambientGround),
    ambient,
    sunColor: new THREE.Color(sunColor),
    sun,
    moon,
  };
}

const NIGHT = look(0x0e1a33, 0x6f86c4, 0x1c2230, 0.55, 0xff9a5c, 0, 0.6);
const DAWN = look(0xf0b890, 0xffd8c2, 0x4a4038, 0.75, 0xffb070, 1.0, 0.1);
const DAY = look(0xa9c9e8, 0xdfeeff, 0x57503f, 1.1, 0xfff2d9, 2.2, 0);
const DUSK = look(0xe48d5e, 0xffc6a2, 0x453a38, 0.7, 0xff8a50, 0.9, 0.1);

const MOON_COLOR = 0x9db4ff;
/** How much of a whole Day the light takes to grow from sunrise to full day, and to fade from full day to sunset. */
const SUN_LOW_SHARE = 0.07;
/** How much of a whole Day the sky stays half-lit after sunset and before sunrise. */
const TWILIGHT_SHARE = 0.04;

export function createLighting(scene: THREE.Scene): Lighting {
  const sky = new THREE.Color().copy(DAY.sky);
  scene.background = sky;

  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  const moon = new THREE.DirectionalLight(MOON_COLOR);
  moon.position.set(0.3, 1, 0.5);
  scene.add(ambient, sun, moon);

  function blend(from: Look, to: Look, weight: number): void {
    sky.lerpColors(from.sky, to.sky, weight);
    scene.fog?.color.copy(sky);
    ambient.color.lerpColors(from.ambientSky, to.ambientSky, weight);
    ambient.groundColor.lerpColors(from.ambientGround, to.ambientGround, weight);
    ambient.intensity = THREE.MathUtils.lerp(from.ambient, to.ambient, weight);
    sun.color.lerpColors(from.sunColor, to.sunColor, weight);
    sun.intensity = THREE.MathUtils.lerp(from.sun, to.sun, weight);
    moon.intensity = THREE.MathUtils.lerp(from.moon, to.moon, weight);
  }

  return {
    sync({ timeOfDay, nightStart }) {
      // The night runs from sunset to sunrise. The light is low at both ends
      // of the daylight, and the sky stays half-lit a little way into the night.
      const sunLow = Math.min(SUN_LOW_SHARE, nightStart / 2);
      const twilight = Math.min(TWILIGHT_SHARE, (1 - nightStart) / 2);
      const moments: ReadonlyArray<readonly [number, Look]> = [
        [0, DAWN],
        [sunLow, DAY],
        [nightStart - sunLow, DAY],
        [nightStart, DUSK],
        [nightStart + twilight, NIGHT],
        [1 - twilight, NIGHT],
        [1, DAWN],
      ];
      let index = 0;
      while (index < moments.length - 2 && timeOfDay >= moments[index + 1][0]) index++;
      const [fromTime, from] = moments[index];
      const [toTime, to] = moments[index + 1];
      blend(from, to, toTime > fromTime ? THREE.MathUtils.clamp((timeOfDay - fromTime) / (toTime - fromTime), 0, 1) : 1);

      // The sun rises in the east (x grows eastwards), climbs, and sets in the west as the night begins.
      const arc = Math.PI * (nightStart > 0 ? Math.min(timeOfDay / nightStart, 1) : 1);
      sun.position.set(Math.cos(arc), Math.sin(arc) + 0.12, -0.45);
    },
  };
}
