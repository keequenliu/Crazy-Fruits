export class LifeManager {
  lives: number;

  constructor(readonly max: number) {
    this.lives = max;
  }

  get empty(): boolean {
    return this.lives <= 0;
  }

  lose(): void {
    this.lives = Math.max(0, this.lives - 1);
  }
}
