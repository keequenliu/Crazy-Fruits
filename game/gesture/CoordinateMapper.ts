import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import type { RegionConfig } from '../../shared/config/gesture';
import type { MotionFrame, Point } from '../../shared/types/motion';

/** 控制区域，单位为“画面高度”：x 已乘宽高比，因此横竖比例一致。 */
interface Region {
  cx: number;
  cy: number;
  width: number;
}

const MIN_SHOULDER_CONFIDENCE = 0.5;
/** 侧身时肩宽会突然变窄；窄于此值（画面高度的比例）不用来更新区域。 */
const MIN_SHOULDER_WIDTH = 0.04;

/**
 * 摄像头坐标 → 画布坐标。
 * 区域跟着玩家的肩膀走，所以站近站远、站偏一点，同样的动作幅度都对应同样的画布距离。
 */
export class CoordinateMapper {
  mirror = true;
  regionScale = 1;
  /** 控制区域对应画布的哪一段（横向，0–1）；单人为整个画布。 */
  center = 0.5;
  span = 1;
  private region: Region | null = null;
  private lastTimestamp = 0;

  constructor(private readonly config: RegionConfig) {}

  get ready(): boolean {
    return this.region !== null;
  }

  /** 用肩膀位置更新控制区域。 */
  track(frame: MotionFrame): void {
    const target = this.regionFrom(frame);
    if (!target) return;
    const dt = frame.timestamp - this.lastTimestamp;
    this.lastTimestamp = frame.timestamp;
    if (!this.region) {
      this.region = target;
      return;
    }
    const k = 1 - Math.exp(-Math.max(0, dt) / this.config.followMs);
    this.region.cx += (target.cx - this.region.cx) * k;
    this.region.cy += (target.cy - this.region.cy) * k;
    this.region.width += (target.width - this.region.width) * k;
  }

  map(x: number, y: number, aspect: number): Point | null {
    if (!this.region) return null;
    const { cx, cy, width } = this.region;
    const w = width * this.regionScale;
    const h = (w * GAME_HEIGHT) / GAME_WIDTH;
    const u = (x * aspect - cx) / w;
    return {
      x: (this.center + (this.mirror ? -u : u) * this.span) * GAME_WIDTH,
      y: (0.5 + (y - cy) / h) * GAME_HEIGHT,
    };
  }

  reset(): void {
    this.region = null;
  }

  private regionFrom(frame: MotionFrame): Region | null {
    const body = frame.body;
    if (!body) return null;
    const { left_shoulder: l, right_shoulder: r } = body;
    if (Math.min(l.confidence, r.confidence) < MIN_SHOULDER_CONFIDENCE) return null;
    const shoulder = Math.hypot((l.x - r.x) * frame.aspect, l.y - r.y);
    if (shoulder < MIN_SHOULDER_WIDTH) return null;
    return {
      cx: ((l.x + r.x) / 2) * frame.aspect,
      cy: (l.y + r.y) / 2 - shoulder * this.config.raiseInShoulders,
      width: shoulder * this.config.widthInShoulders,
    };
  }
}
