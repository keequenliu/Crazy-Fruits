import type { GestureConfig } from '../../shared/config/gesture';
import type { HandId, Point, SlashSegment } from '../../shared/types/motion';
import { OneEuroFilter } from './OneEuroFilter';

interface Sample extends Point {
  t: number;
}

export interface TrailPoint extends Point {
  /** 收到该点的本地时间。 */
  at: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 单只手的轨迹：平滑、挥动判定、切割线生成。左右手各用一个实例，互不影响。 */
export class HandTracker {
  /** 平滑后的当前位置；手丢失时为 null。 */
  position: Point | null = null;
  swinging = false;
  trail: TrailPoint[] = [];
  /** 挥动中推算的刀尖位置，用于显示。 */
  aim: TrailPoint | null = null;

  private samples: Sample[] = [];
  private lastRaw: Sample | null = null;
  private lastSeenAt = 0;
  private slowSince: number | null = null;
  private outliers = 0;
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;

  constructor(
    private readonly player: number,
    private readonly hand: HandId,
    public config: GestureConfig,
  ) {
    this.fx = new OneEuroFilter(config.filterMinCutoff, config.filterBeta);
    this.fy = new OneEuroFilter(config.filterMinCutoff, config.filterBeta);
  }

  /**
   * 输入一个画布坐标。
   * @param t 采集时间；速度按它计算
   * @param now 本地时间；轨迹消失和丢失判定按它计算
   */
  push(t: number, now: number, raw: Point, confidence: number): SlashSegment[] {
    const c = this.config;
    if (confidence < c.minConfidence) return [];
    if (this.lastRaw && t <= this.lastRaw.t) return [];

    if (this.lastRaw && t - this.lastRaw.t > c.bridgeMs) this.reset();

    if (this.lastRaw) {
      const speed = (distance(this.lastRaw, raw) / (t - this.lastRaw.t)) * 1000;
      if (speed > c.maxSpeed) {
        // 单帧跳变丢弃；连续两帧都在新位置，则承认新位置但不连线。
        this.outliers++;
        if (this.outliers < 2) return [];
        this.reset();
      }
    }
    this.outliers = 0;

    const dt = this.lastRaw ? (t - this.lastRaw.t) / 1000 : 0;
    this.lastRaw = { t, x: raw.x, y: raw.y };
    this.lastSeenAt = now;
    const p: Sample = { t, x: this.fx.filter(raw.x, dt), y: this.fy.filter(raw.y, dt) };
    this.position = { x: p.x, y: p.y };
    this.aim = null;
    this.samples.push(p);
    while (this.samples.length > 2 && t - this.samples[0].t > c.windowMs) this.samples.shift();
    if (this.samples.length < 2) return [];

    const prev = this.samples[this.samples.length - 2];
    const speed = this.speedBetween(prev, p);
    const segments = this.swinging
      ? this.continueSwing(prev, p, speed, now)
      : speed >= c.startSpeed ? this.tryStart(p, now) : [];
    if (segments.length > 0) segments.push(this.lead(prev, p, now));
    return segments;
  }

  /** 每个渲染帧调用：清理过期轨迹和丢失的手。 */
  tick(now: number): void {
    while (this.trail.length > 0 && now - this.trail[0].at > this.config.trailMs) this.trail.shift();
    if (this.position && now - this.lastSeenAt > this.config.lostMs) {
      this.reset();
      this.trail = [];
    }
  }

  reset(): void {
    this.position = null;
    this.aim = null;
    this.swinging = false;
    this.samples = [];
    this.lastRaw = null;
    this.slowSince = null;
    this.outliers = 0;
    this.fx.reset();
    this.fy.reset();
  }

  private speedBetween(a: Sample, b: Sample): number {
    return (distance(a, b) / (b.t - a.t)) * 1000;
  }

  /** 从当前点往回找连续的快速段；够长够久才算挥动，并把这几段一起补成切割线。 */
  private tryStart(p: Sample, now: number): SlashSegment[] {
    const c = this.config;
    let first = this.samples.length - 1;
    while (first > 0 && this.speedBetween(this.samples[first - 1], this.samples[first]) >= c.endSpeed) first--;
    const start = this.samples[first];
    if (distance(start, p) < c.minDistance || p.t - start.t < c.minDurationMs) return [];

    this.swinging = true;
    this.slowSince = null;
    this.trail = [{ x: start.x, y: start.y, at: now }];
    const segments: SlashSegment[] = [];
    for (let i = first + 1; i < this.samples.length; i++) {
      segments.push(this.segment(this.samples[i - 1], this.samples[i], now));
    }
    return segments;
  }

  private continueSwing(prev: Sample, p: Sample, speed: number, now: number): SlashSegment[] {
    if (speed >= this.config.endSpeed) {
      this.slowSince = null;
      return [this.segment(prev, p, now)];
    }
    this.slowSince ??= prev.t;
    if (p.t - this.slowSince >= this.config.endHoldMs) {
      this.swinging = false;
      this.slowSince = null;
      // 只留当前点，避免下一次挥动把减速段也算进去。
      this.samples = [p];
    }
    return [];
  }

  /** 摄像头和识别总会慢几十毫秒，按当前速度补上手已经挥过去的一小段。 */
  private lead(prev: Sample, p: Sample, now: number): SlashSegment {
    const { leadMs, maxLead } = this.config;
    const k = Math.min(leadMs / (p.t - prev.t), maxLead / (distance(prev, p) || 1));
    const to = { x: p.x + (p.x - prev.x) * k, y: p.y + (p.y - prev.y) * k };
    this.aim = { ...to, at: now };
    return { player: this.player, hand: this.hand, from: { x: p.x, y: p.y }, to, durationMs: 0, predicted: true };
  }

  private segment(from: Sample, to: Sample, now: number): SlashSegment {
    this.trail.push({ x: to.x, y: to.y, at: now });
    return {
      player: this.player,
      hand: this.hand,
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      durationMs: to.t - from.t,
    };
  }
}
