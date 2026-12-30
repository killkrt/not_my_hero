import type { ClockSettings } from './settings';
import type { Clock } from './state';

/**
 * The clock of a world. It counts whole steps, so the time never drifts: a
 * Day is a whole number of steps, and so is its night.
 */
export interface WorldClock {
  /** What the clock shows. The same object for the whole life of the world, always current. */
  readonly state: Clock;
  /** Set the clock to the moment after the world has advanced `step` steps. */
  setStep(step: number): void;
}

export function createClock(settings: ClockSettings, stepSeconds: number): WorldClock {
  const stepsPerDay = Math.max(1, Math.round(settings.dayLengthSeconds / stepSeconds));
  const stepsOfNight = Math.min(stepsPerDay, Math.max(0, Math.round(settings.nightLengthSeconds / stepSeconds)));
  /** The night is the end of the Day: it starts at this step of the Day. */
  const nightStartStep = stepsPerDay - stepsOfNight;

  const state = { day: 1, timeOfDay: 0, isNight: false, nightStart: nightStartStep / stepsPerDay };

  function setStep(step: number): void {
    const stepOfDay = step % stepsPerDay;
    state.day = 1 + Math.floor(step / stepsPerDay);
    state.timeOfDay = stepOfDay / stepsPerDay;
    state.isNight = stepOfDay >= nightStartStep;
  }
  setStep(0);

  return { state, setStep };
}
