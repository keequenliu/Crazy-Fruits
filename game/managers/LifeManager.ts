export class LifeManager {
  lives: number;

  constructor(readonly max: number) {
    this.lives = max;
  }

  get empty(): boolean {
    return this.lives <= 0;
  }

  /** 补一颗心；已满时返回 false。 */
  gain(): boolean {
    if (this.lives >= this.max) return false;
    this.lives++;
    return true;
  }

  lose(): void {
    this.lives = Math.max(0, this.lives - 1);
  }
}
