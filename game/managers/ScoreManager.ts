import { RULES } from '../../shared/config/game';

/** 分数与连击。时间由调用方传入，单位毫秒。 */
export class ScoreManager {
  score = 0;
  sliced = 0;
  combo = 0;
  maxCombo = 0;
  /** 双倍得分期间为 2。 */
  multiplier = 1;
  private lastSliceAt = -Infinity;

  /** 切中一个水果，返回本次得分。 */
  slice(points: number, now: number): number {
    this.combo = now - this.lastSliceAt <= RULES.comboWindowMs ? this.combo + 1 : 1;
    this.lastSliceAt = now;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.sliced++;
    const steps = Math.max(0, this.combo - RULES.comboBonusFrom + 1);
    return this.bonus(points + Math.min(RULES.comboBonusMax, steps * RULES.comboBonusStep));
  }

  /** 额外奖励分，不影响连击。 */
  bonus(points: number): number {
    const gained = points * this.multiplier;
    this.score += gained;
    return gained;
  }

  update(now: number): void {
    if (now - this.lastSliceAt > RULES.comboWindowMs) this.combo = 0;
  }

  breakCombo(): void {
    this.combo = 0;
    this.lastSliceAt = -Infinity;
  }
}
