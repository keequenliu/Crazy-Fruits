import type { PlayerCount, Sensitivity } from '../../shared/types/game';
import type { MotionFrame, SlashSegment } from '../../shared/types/motion';
import { GestureEngine } from './GestureEngine';

/** 多久没看到就把位置让给新来的人。 */
const RELEASE_MS = 1500;
/** 同一个人两帧之间肩膀中点的最大移动，单位肩宽。 */
const MAX_MOVE_IN_SHOULDERS = 2.5;
/** 两个结果的肩膀中点比这还近，是模型把同一个人报了两次。 */
const DUPLICATE_IN_SHOULDERS = 0.5;
/** 双人时每人控制的画布范围：左边的人偏左，右边的人偏右，中间重叠。 */
const TWO_PLAYER_SPAN = 0.72;

interface Detection {
  frame: MotionFrame;
  x: number;
  y: number;
  shoulder: number;
}

interface Slot {
  engine: GestureEngine;
  x: number;
  y: number;
  seenAt: number;
  /** 每次换人加一，校准据此重新开始。 */
  epoch: number;
}

const emptySlot = (player: number): Slot => ({ engine: new GestureEngine(player), x: 0, y: 0, seenAt: -Infinity, epoch: 0 });

/** 把识别到的人固定分配给玩家位；每个玩家位有独立的手势识别。 */
export class PlayerTracker {
  count: PlayerCount = 1;
  private readonly slots: Slot[] = [emptySlot(0), emptySlot(1)];

  /** 当前参与的玩家，双人时 0 号在屏幕左侧。 */
  get players(): GestureEngine[] {
    return this.slots.slice(0, this.count).map((s) => s.engine);
  }

  epoch(player: number): number {
    return this.slots[player].epoch;
  }

  configure(sensitivity: Sensitivity, mirror: boolean): void {
    for (const s of this.slots) s.engine.configure(sensitivity, mirror);
  }

  setCount(count: PlayerCount): void {
    this.count = count;
    this.slots.forEach((s, i) => {
      const { mapper } = s.engine;
      mapper.span = count === 1 ? 1 : TWO_PLAYER_SPAN;
      mapper.center = count === 1 ? 0.5 : i === 0 ? TWO_PLAYER_SPAN / 2 : 1 - TWO_PLAYER_SPAN / 2;
    });
    this.reset();
  }

  /** @param frames 同一时刻识别到的人，每人一项；没有人时为空 */
  handleFrames(frames: readonly MotionFrame[], now: number): void {
    if (this.count === 1) {
      const frame = frames.find((f) => f.body);
      if (frame) this.feed(this.slots[0], frame, now);
      return;
    }
    const people = this.detections(frames);
    const taken = this.match(people, now);
    this.keepOrder(taken);
    taken.forEach((d, slot) => {
      slot.x = d.x;
      slot.y = d.y;
      this.feed(slot, d.frame, now);
    });
  }

  tick(now: number): void {
    for (const s of this.slots) s.engine.tick(now);
  }

  takeSlashes(): SlashSegment[] {
    return this.players.flatMap((p) => p.takeSlashes());
  }

  /** 最近看到的玩家数。 */
  visible(now: number, withinMs: number): number {
    return this.players.filter((p) => p.playerVisible(now, withinMs)).length;
  }

  reset(): void {
    for (const s of this.slots) this.clear(s);
  }

  private feed(slot: Slot, frame: MotionFrame, now: number): void {
    slot.seenAt = now;
    slot.engine.handleFrame(frame, now);
  }

  private clear(slot: Slot): void {
    slot.engine.reset();
    slot.seenAt = -Infinity;
    slot.epoch++;
  }

  private detections(frames: readonly MotionFrame[]): Detection[] {
    const out: Detection[] = [];
    for (const frame of frames) {
      if (!frame.body) continue;
      const { left_shoulder: l, right_shoulder: r } = frame.body;
      const d: Detection = {
        frame,
        x: ((l.x + r.x) / 2) * frame.aspect,
        y: (l.y + r.y) / 2,
        shoulder: Math.hypot((l.x - r.x) * frame.aspect, l.y - r.y),
      };
      const duplicate = out.some(
        (o) => Math.hypot(o.x - d.x, o.y - d.y) < Math.max(o.shoulder, d.shoulder) * DUPLICATE_IN_SHOULDERS,
      );
      if (!duplicate) out.push(d);
    }
    return out;
  }

  /** 先按距离最近认回原来的玩家，剩下的人进入空位。模型给出的顺序不固定，不能直接使用。 */
  private match(people: Detection[], now: number): Map<Slot, Detection> {
    const taken = new Map<Slot, Detection>();
    const used = new Set<Detection>();
    const pairs = this.slots
      .filter((s) => now - s.seenAt <= RELEASE_MS)
      .flatMap((slot) => people.map((d) => ({ slot, d, distance: Math.hypot(slot.x - d.x, slot.y - d.y) })))
      .filter((p) => p.distance <= p.d.shoulder * MAX_MOVE_IN_SHOULDERS)
      .sort((a, b) => a.distance - b.distance);
    for (const { slot, d } of pairs) {
      if (taken.has(slot) || used.has(d)) continue;
      taken.set(slot, d);
      used.add(d);
    }
    for (const d of people) {
      if (used.has(d)) continue;
      const free = this.slots.find((s) => !taken.has(s) && now - s.seenAt > RELEASE_MS);
      if (!free) continue;
      this.clear(free);
      taken.set(free, d);
    }
    return taken;
  }

  /** 新玩家加入时，让站在屏幕左侧的人成为 0 号。之后即使两人走动交错也不再对调。 */
  private keepOrder(taken: Map<Slot, Detection>): void {
    const [a, b] = this.slots;
    const da = taken.get(a);
    const db = taken.get(b);
    if (!da || !db || (a.seenAt > -Infinity && b.seenAt > -Infinity)) return;
    const side = a.engine.mapper.mirror ? -1 : 1;
    if ((da.x - db.x) * side <= 0) return;
    this.clear(a);
    this.clear(b);
    taken.set(a, db);
    taken.set(b, da);
  }
}
