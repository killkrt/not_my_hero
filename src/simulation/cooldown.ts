/** Keeps a shortest time between one start of a Building and the next, also when no spot was found for it. */
export class Cooldown {
  private stepsLeft = 0;

  constructor(private readonly steps: number) {}

  /** Let one step pass. Returns true when the time is over, or never began. */
  passStep(): boolean {
    if (this.stepsLeft === 0) return true;
    this.stepsLeft -= 1;
    return false;
  }

  restart(): void {
    this.stepsLeft = this.steps;
  }
}
