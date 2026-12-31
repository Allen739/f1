/**
 * Turns uneven display frames into an exact number of fixed physics steps.
 * `alpha` is how far the display is between the last two steps, for smooth drawing.
 */
export class FixedClock {
  private bank = 0;
  alpha = 0;
  steps = 0;
  readonly step: number;
  readonly maxSteps: number;
  constructor(step: number, maxSteps = 12) {
    this.step = step;
    this.maxSteps = maxSteps;
  }
  advance(seconds: number, run: () => void) {
    this.bank += Math.min(seconds, this.maxSteps * this.step); // after a long stall the game slows instead of jumping
    while (this.bank >= this.step - 1e-9) {
      run();
      this.bank -= this.step;
      this.steps++;
    }
    this.alpha = Math.max(0, this.bank / this.step);
  }
}
