import { cellAt } from './grid';
import type { Grid } from './grid';
import type { Harvest, Plant } from './harvest';
import { Regrowth } from './regrowth';
import type { PlantSettings } from './settings';
import type { Tree } from './state';

/**
 * The trees of the world, those standing and those felled. Felling one gives a
 * unit of Wood. It grows back in the same place, unless a Building has risen
 * there in the meantime.
 */
export class Woods implements Harvest {
  readonly resource = 'wood';
  /** The trees standing now. A new list each time one goes or comes back. */
  standing: readonly Tree[];
  /** The trees that do not stand now, also those that will never be back. */
  private readonly felled = new Set<Plant>();
  private readonly regrowth: Regrowth<Tree>;

  constructor(
    readonly plants: readonly Tree[],
    private readonly grid: Grid,
    settings: PlantSettings,
    stepSeconds: number,
  ) {
    this.standing = plants;
    this.regrowth = new Regrowth(settings.treeRegrowSeconds, stepSeconds);
  }

  unitsOn(tree: Plant): number {
    return this.felled.has(tree) ? 0 : 1;
  }

  take(tree: Tree): void {
    this.felled.add(tree);
    this.standing = this.standing.filter((other) => other !== tree);
    this.regrowth.begin(tree);
  }

  /** Let the felled trees grow for one step. */
  advance(): void {
    const back = this.regrowth.advance().filter((tree) => !this.grid.buildBlocked[cellAt(this.grid, tree.x, tree.y)]);
    if (back.length === 0) return;
    for (const tree of back) this.felled.delete(tree);
    this.standing = [...this.standing, ...back];
  }
}
