const TWO_PI = Math.PI * 2;

function smoothing(cutoff: number, dt: number): number {
  const r = TWO_PI * cutoff * dt;
  return r / (r + 1);
}

/** One Euro 滤波：慢动作时抑制抖动，快动作时几乎不增加延迟。 */
export class OneEuroFilter {
  private value: number | null = null;
  private velocity = 0;

  constructor(
    private readonly minCutoff: number,
    private readonly beta: number,
    private readonly velocityCutoff = 2,
  ) {}

  /** @param dt 距上一次的时间，秒 */
  filter(x: number, dt: number): number {
    if (this.value === null || dt <= 0) {
      this.value = x;
      this.velocity = 0;
      return x;
    }
    const v = (x - this.value) / dt;
    this.velocity += smoothing(this.velocityCutoff, dt) * (v - this.velocity);
    // 取瞬时速度和平滑速度中较大者，低帧率下起挥第一帧也能立刻跟上。
    const speed = Math.max(Math.abs(this.velocity), Math.abs(v));
    this.value += smoothing(this.minCutoff + this.beta * speed, dt) * (x - this.value);
    return this.value;
  }

  reset(): void {
    this.value = null;
    this.velocity = 0;
  }
}
