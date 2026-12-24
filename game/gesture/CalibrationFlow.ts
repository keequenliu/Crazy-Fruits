import { HANDS, type HandId, type MotionFrame } from '../../shared/types/motion';

export type CalibrationStep = 'find_player' | 'raise_hands' | 'swing' | 'done';

const HOLD_PLAYER_MS = 600;
const HOLD_HAND_MS = 400;
const LOST_MS = 1500;
const MIN_CONFIDENCE = 0.5;

/** 校准步骤：找到玩家 → 举起双手 → 双手各挥一次 → 完成。 */
export class CalibrationFlow {
  step: CalibrationStep = 'find_player';
  readonly raised: Record<HandId, boolean> = { left: false, right: false };
  readonly swung: Record<HandId, boolean> = { left: false, right: false };
  private playerSince: number | null = null;
  private readonly raisedSince: Record<HandId, number | null> = { left: null, right: null };
  private lastPlayerAt = 0;

  onFrame(frame: MotionFrame, now: number): void {
    const body = frame.body;
    const visible =
      body !== null && Math.min(body.left_shoulder.confidence, body.right_shoulder.confidence) >= MIN_CONFIDENCE;
    if (!visible) {
      this.playerSince = null;
      return;
    }
    this.lastPlayerAt = now;
    this.playerSince ??= now;
    if (this.step === 'find_player' && now - this.playerSince >= HOLD_PLAYER_MS) this.step = 'raise_hands';
    if (this.step !== 'raise_hands') return;

    for (const hand of HANDS) {
      const up =
        frame[`${hand}_confidence`] >= MIN_CONFIDENCE && frame[`${hand}_wrist_y`] < body[`${hand}_shoulder`].y;
      if (!up) this.raisedSince[hand] = null;
      else {
        this.raisedSince[hand] ??= now;
        if (now - this.raisedSince[hand]! >= HOLD_HAND_MS) this.raised[hand] = true;
      }
    }
    if (this.raised.left && this.raised.right) this.step = 'swing';
  }

  onSwing(hand: HandId): void {
    if (this.step !== 'swing') return;
    this.swung[hand] = true;
    if (this.swung.left && this.swung.right) this.step = 'done';
  }

  /** 玩家离开太久就从头开始。 */
  tick(now: number): void {
    if (this.step === 'find_player' || this.step === 'done' || now - this.lastPlayerAt <= LOST_MS) return;
    this.step = 'find_player';
    this.playerSince = null;
    for (const h of HANDS) {
      this.raised[h] = false;
      this.swung[h] = false;
      this.raisedSince[h] = null;
    }
  }
}
