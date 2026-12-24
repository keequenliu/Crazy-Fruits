import { GESTURE, REGION, SENSITIVITY, type GestureConfig } from '../../shared/config/gesture';
import type { Sensitivity } from '../../shared/types/game';
import { HANDS, type HandId, type MotionFrame, type Point, type SlashSegment } from '../../shared/types/motion';
import { CoordinateMapper } from './CoordinateMapper';
import { HandTracker } from './HandTracker';

/** 两腕互换后总路程若小于原来的这个比例，认为识别把左右手标反了。 */
const SWAP_RATIO = 0.4;
/** 互换判断只在位移足够大时进行，像素。 */
const SWAP_MIN_DISTANCE = 260;

/** 没有场景取用时最多保留的帧数。 */
const MAX_KEPT_FRAMES = 30;

interface TimedFrame {
  frame: MotionFrame;
  /** 收到的本地时间。 */
  at: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 动作数据 → 双手切割线。不依赖摄像头，也不依赖游戏引擎。 */
export class GestureEngine {
  readonly mapper = new CoordinateMapper(REGION);
  readonly hands: Record<HandId, HandTracker>;
  /** 最近一帧原始数据，供校准和调试显示。 */
  lastFrame: MotionFrame | null = null;
  private lastFrameAt = -Infinity;
  private pending: SlashSegment[] = [];
  private frames: TimedFrame[] = [];
  private swapped = false;

  constructor(private readonly player = 0) {
    this.hands = {
      left: new HandTracker(player, 'left', GESTURE),
      right: new HandTracker(player, 'right', GESTURE),
    };
  }

  configure(sensitivity: Sensitivity, mirror: boolean): void {
    const s = SENSITIVITY[sensitivity];
    const config: GestureConfig = {
      ...GESTURE,
      startSpeed: GESTURE.startSpeed * s.threshold,
      endSpeed: GESTURE.endSpeed * s.threshold,
      minDistance: GESTURE.minDistance * s.threshold,
    };
    for (const h of HANDS) this.hands[h].config = config;
    this.mapper.regionScale = s.region;
    this.mapper.mirror = mirror;
  }

  handleFrame(frame: MotionFrame, now: number): void {
    this.lastFrame = frame;
    if (!frame.body) return;
    this.frames.push({ frame, at: now });
    if (this.frames.length > MAX_KEPT_FRAMES) this.frames.shift();
    this.lastFrameAt = now;
    this.mapper.track(frame);
    const left = this.mapper.map(frame.left_wrist_x, frame.left_wrist_y, frame.aspect);
    const right = this.mapper.map(frame.right_wrist_x, frame.right_wrist_y, frame.aspect);
    if (!left || !right) return;
    let l = { p: left, c: frame.left_confidence };
    let r = { p: right, c: frame.right_confidence };
    if (this.checkSwap(l, r)) [l, r] = [r, l];
    this.pushHand('left', frame.timestamp, now, l.p, l.c);
    this.pushHand('right', frame.timestamp, now, r.p, r.c);
  }

  /** 直接输入画布坐标（鼠标、遥控器）。 */
  pushHand(hand: HandId, t: number, now: number, p: Point, confidence = 1): void {
    this.pending.push(...this.hands[hand].push(t, now, p, confidence));
  }

  /** 直接提交一条切割线（遥控器）。 */
  pushSlash(hand: HandId, from: Point, to: Point, now: number): void {
    const tracker = this.hands[hand];
    tracker.trail = [
      { ...from, at: now },
      { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, at: now },
      { ...to, at: now },
    ];
    this.pending.push({ player: this.player, hand, from, to, durationMs: 0 });
  }

  /** 取走上次调用以来产生的全部切割线。 */
  takeSlashes(): SlashSegment[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  /** 取走上次调用以来的原始帧，供校准使用。 */
  takeFrames(): TimedFrame[] {
    const out = this.frames;
    this.frames = [];
    return out;
  }

  tick(now: number): void {
    for (const h of HANDS) this.hands[h].tick(now);
    if (!this.hands.left.position || !this.hands.right.position) this.swapped = false;
  }

  /** 最近是否看到玩家。 */
  playerVisible(now: number, withinMs: number): boolean {
    return now - this.lastFrameAt <= withinMs;
  }

  reset(): void {
    for (const h of HANDS) {
      this.hands[h].reset();
      this.hands[h].trail = [];
    }
    this.mapper.reset();
    this.pending = [];
    this.frames = [];
    this.swapped = false;
    this.lastFrame = null;
    this.lastFrameAt = -Infinity;
  }

  /** 双手交叉时模型可能突然对调左右腕，那会横贯屏幕误切一刀；这里保持每条轨迹的连续性。 */
  private checkSwap(l: { p: Point; c: number }, r: { p: Point; c: number }): boolean {
    const pl = this.hands.left.position;
    const pr = this.hands.right.position;
    if (!pl || !pr || Math.min(l.c, r.c) < GESTURE.minConfidence) return this.swapped;
    const [a, b] = this.swapped ? [r.p, l.p] : [l.p, r.p];
    const keep = distance(pl, a) + distance(pr, b);
    const flip = distance(pl, b) + distance(pr, a);
    if (keep > SWAP_MIN_DISTANCE * 2 && flip < keep * SWAP_RATIO) this.swapped = !this.swapped;
    return this.swapped;
  }
}
