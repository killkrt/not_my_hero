/** What grows back some time after the Villagers took it: felled trees, and the Berries of empty bushes. */
export class Regrowth<T> {
  /** What is growing and the step it is back at, the first to be back first. */
  private readonly growing: { readonly plant: T; readonly backAt: number }[] = [];
  private readonly stepsToGrow: number;
  private step = 0;

  constructor(seconds: number, stepSeconds: number) {
    this.stepsToGrow = Math.max(1, Math.round(seconds / stepSeconds));
  }

  begin(plant: T): void {
    this.growing.push({ plant, backAt: this.step + this.stepsToGrow });
  }

  /** Let everything grow for one step. Returns what is back at this step. */
  advance(): readonly T[] {
    this.step += 1;
    let count = 0;
    while (count < this.growing.length && this.growing[count].backAt <= this.step) count += 1;
    return this.growing.splice(0, count).map(({ plant }) => plant);
  }
}
