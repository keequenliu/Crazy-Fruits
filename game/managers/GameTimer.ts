/** 倒计时；不限时的模式不使用。 */
export class GameTimer {
  constructor(public remainingMs: number) {}

  get expired(): boolean {
    return this.remainingMs <= 0;
  }

  /** 正数加时间，负数减时间。 */
  add(ms: number): void {
    this.remainingMs = Math.max(0, this.remainingMs + ms);
  }
}
