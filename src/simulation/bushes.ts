import type { Harvest, Plant } from './harvest';
import type { PlantSettings } from './settings';
import type { BerryBush } from './state';

/** A berry bush as the Simulation itself sees it: the same facts, but writable. */
type MutableBush = { -readonly [K in keyof BerryBush]: BerryBush[K] };

/**
 * The berry bushes of the world, full at first. Picking takes one unit of
 * Berries off a bush; once it is empty, it is left alone until it is full again.
 */
export class Bushes implements Harvest {
  readonly resource = 'berries';
  readonly plants: readonly MutableBush[];
  /** The same bushes as `plants`, but a new list each time the Berries on one of them change. */
  current: readonly BerryBush[];
  /** The empty bushes and the step each will be full at, the first to be full first. */
  private readonly refilling: { readonly bush: MutableBush; readonly fullAt: number }[] = [];
  private readonly berriesPerBush: number;
  private readonly stepsToRefill: number;
  private step = 0;

  constructor(places: readonly Plant[], settings: PlantSettings, stepSeconds: number) {
    this.berriesPerBush = settings.berriesPerBush;
    this.stepsToRefill = Math.max(1, Math.round(settings.bushRefillSeconds / stepSeconds));
    this.plants = places.map(({ id, x, y }) => ({ id, x, y, berries: settings.berriesPerBush }));
    this.current = this.plants;
  }

  unitsOn(bush: MutableBush): number {
    return bush.berries;
  }

  take(bush: MutableBush): void {
    bush.berries -= 1;
    if (bush.berries < 1) this.refilling.push({ bush, fullAt: this.step + this.stepsToRefill });
    this.current = [...this.plants];
  }

  /** Let the empty bushes grow new Berries for one step. */
  advance(): void {
    this.step += 1;
    let count = 0;
    while (count < this.refilling.length && this.refilling[count].fullAt <= this.step) count += 1;
    if (count === 0) return;
    for (const { bush } of this.refilling.splice(0, count)) bush.berries = this.berriesPerBush;
    this.current = [...this.plants];
  }
}
