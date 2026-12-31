import type { Harvest, Plant } from './harvest';
import { Regrowth } from './regrowth';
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
  private readonly regrowth: Regrowth<MutableBush>;
  private readonly berriesPerBush: number;

  constructor(places: readonly Plant[], settings: PlantSettings, stepSeconds: number) {
    this.berriesPerBush = settings.berriesPerBush;
    this.regrowth = new Regrowth(settings.bushRefillSeconds, stepSeconds);
    this.plants = places.map(({ id, x, y }) => ({ id, x, y, berries: settings.berriesPerBush }));
    this.current = this.plants;
  }

  unitsOn(bush: MutableBush): number {
    return bush.berries;
  }

  take(bush: MutableBush): void {
    bush.berries -= 1;
    if (bush.berries < 1) this.regrowth.begin(bush);
    this.current = [...this.plants];
  }

  /** Let the empty bushes grow new Berries for one step. */
  advance(): void {
    const full = this.regrowth.advance();
    if (full.length === 0) return;
    for (const bush of full) bush.berries = this.berriesPerBush;
    this.current = [...this.plants];
  }
}
