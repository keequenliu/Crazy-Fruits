import type { Point } from '../../shared/types/motion';

export interface DwellArea {
  contains(p: Point): boolean;
}

export interface DwellState<T> {
  target: T;
  /** 0–1，到 1 时按下。 */
  progress: number;
  at: Point;
}

const HOLD_MS = 1000;
/** 离开按钮不超过这个时长不清零，手抖或丢一两帧不影响。 */
const GRACE_MS = 220;

/**
 * 手停在按钮上一会儿就按下。用停留而不是挥动来选择，走动或随手一挥不会误选。
 * 刚打开页面时手如果已经在按钮上，要先移开一次才开始计时。
 */
export class DwellSelector<T extends DwellArea> {
  private held: DwellState<T> | null = null;
  private heldMs = 0;
  private lastInsideAt = -Infinity;
  private armed = false;

  /** 返回本次应当按下的目标。 */
  update(hands: readonly Point[], targets: readonly T[], now: number, deltaMs: number): T | null {
    const over = hands.flatMap((p) => targets.filter((t) => t.contains(p)).map((target) => ({ target, p })));
    if (!this.armed) {
      if (over.length === 0 && hands.length > 0) this.armed = true;
      return null;
    }
    const hit = over.find((o) => o.target === this.held?.target) ?? over[0];
    if (!hit) {
      if (now - this.lastInsideAt > GRACE_MS) this.held = null;
      return null;
    }
    this.lastInsideAt = now;
    if (this.held?.target !== hit.target) this.heldMs = 0;
    else this.heldMs += deltaMs;
    this.held = { target: hit.target, progress: Math.min(1, this.heldMs / HOLD_MS), at: hit.p };
    if (this.heldMs < HOLD_MS) return null;
    this.reset();
    return hit.target;
  }

  get state(): DwellState<T> | null {
    return this.held;
  }

  /** 按钮换了一批时调用。 */
  reset(): void {
    this.held = null;
    this.heldMs = 0;
    this.armed = false;
  }
}
