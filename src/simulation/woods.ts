import { cellAt } from './grid';
import type { Grid } from './grid';
import type { Harvest, Plant } from './harvest';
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
  /** The trees growing back and the step each will be back at, the first to be back first. */
  private growing: { readonly tree: Tree; readonly backAt: number }[] = [];
  private readonly stepsToGrow: number;
  private step = 0;

  constructor(
    readonly plants: readonly Tree[],
    private readonly grid: Grid,
    settings: PlantSettings,
    stepSeconds: number,
  ) {
    this.standing = plants;
    this.stepsToGrow = Math.max(1, Math.round(settings.treeRegrowSeconds / stepSeconds));
  }

  unitsOn(tree: Plant): number {
    return this.felled.has(tree) ? 0 : 1;
  }

  take(tree: Tree): void {
    this.felled.add(tree);
    this.standing = this.standing.filter((other) => other !== tree);
    this.growing.push({ tree, backAt: this.step + this.stepsToGrow });
  }

  /** Let the felled trees grow for one step. */
  advance(): void {
    this.step += 1;
    let count = 0;
    while (count < this.growing.length && this.growing[count].backAt <= this.step) count += 1;
    if (count === 0) return;
    const back = this.growing
      .splice(0, count)
      .map(({ tree }) => tree)
      .filter((tree) => !this.grid.buildBlocked[cellAt(this.grid, tree.x, tree.y)]);
    if (back.length === 0) return;
    for (const tree of back) this.felled.delete(tree);
    this.standing = [...this.standing, ...back];
  }
}
