import { describe, expect, it } from 'vitest';
import { GestureEngine } from '../game/gesture/GestureEngine';
import { GESTURE } from '../shared/config/gesture';
import type { Point, SlashSegment } from '../shared/types/motion';
import { emptyFrame, frame, seeded } from './helpers';

const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

interface Motion {
  left: (t: number) => Point | null;
  right: (t: number) => Point | null;
}

/** 按给定帧率播放一段动作，返回产生的切割线。 */
function play(engine: GestureEngine, fps: number, durationMs: number, motion: Motion, start = 0): SlashSegment[] {
  const out: SlashSegment[] = [];
  for (let t = 0; t <= durationMs; t += 1000 / fps) {
    engine.handleFrame(frame(start + t + 1, motion.left(t), motion.right(t)), start + t + 1);
    engine.tick(start + t + 1);
    out.push(...engine.takeSlashes());
  }
  return out;
}

/** 静止 400ms，再用 swingMs 从 a 挥到 b，之后停住。 */
const swing = (a: Point, b: Point, swingMs = 300) => (t: number) =>
  lerp(a, b, Math.max(0, Math.min(1, (t - 400) / swingMs)));
const still = (p: Point) => () => p;

const L_OUT = { x: 0.72, y: 0.4 };
const L_IN = { x: 0.45, y: 0.5 };
const R_OUT = { x: 0.28, y: 0.4 };
const R_IN = { x: 0.55, y: 0.5 };
const total = (s: SlashSegment[]) => s.reduce((n, g) => n + Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y), 0);

describe.each([10, 15, 30])('%i FPS 识别', (fps) => {
  it('一次挥动产生连续的切割线，且只来自挥动的那只手', () => {
    const all = play(new GestureEngine(), fps, 1200, { left: still(L_OUT), right: swing(R_OUT, L_OUT) });
    const s = all.filter((g) => !g.predicted);
    // 每次识别后往前推算一小段，长度有上限。
    const leads = all.filter((g) => g.predicted);
    expect(leads.length).toBeGreaterThan(0);
    for (const g of leads) expect(total([g])).toBeLessThanOrEqual(GESTURE.maxLead + 1);
    expect(s.length).toBeGreaterThan(0);
    expect(new Set(s.map((g) => g.hand))).toEqual(new Set(['right']));
    for (let i = 1; i < s.length; i++) expect(s[i].from).toEqual(s[i - 1].to);
    // 全程约 2200 像素，大部分应被切割线覆盖。
    expect(total(s)).toBeGreaterThan(1300);
  });

  it('双手同时挥动并交叉，各自产生切割线', () => {
    const s = play(new GestureEngine(), fps, 1200, { left: swing(L_OUT, L_IN), right: swing(R_OUT, R_IN) });
    const dir = (hand: string) => {
      const own = s.filter((g) => g.hand === hand);
      return Math.sign(own[own.length - 1].to.x - own[0].from.x);
    };
    // 镜像后左手从画布左侧向右挥，右手相反。
    expect(dir('left')).toBe(1);
    expect(dir('right')).toBe(-1);
  });

  it('静止加识别抖动不会误切', () => {
    const rnd = seeded(fps);
    const jitter = (p: Point) => () => ({ x: p.x + (rnd() - 0.5) * 0.012, y: p.y + (rnd() - 0.5) * 0.012 });
    expect(play(new GestureEngine(), fps, 10_000, { left: jitter(L_OUT), right: jitter(R_OUT) })).toEqual([]);
  });

  it('慢慢移动手不算挥动', () => {
    const s = play(new GestureEngine(), fps, 3500, { left: still(L_OUT), right: swing(R_OUT, L_OUT, 3000) });
    expect(s).toEqual([]);
  });
});

describe('识别异常', () => {
  it('挥动中途丢一帧手腕，切割线仍然连上', () => {
    const move = swing(R_OUT, L_OUT);
    const s = play(new GestureEngine(), 20, 1200, {
      left: still(L_OUT),
      right: (t) => (Math.abs(t - 500) < 1 ? null : move(t)),
    });
    expect(total(s)).toBeGreaterThan(1300);
  });

  it('单帧跳变被丢弃', () => {
    const s = play(new GestureEngine(), 30, 1000, {
      left: still(L_OUT),
      right: (t) => (Math.abs(t - 500) < 5 ? { x: 0.9, y: 0.9 } : R_OUT),
    });
    expect(s).toEqual([]);
  });

  it('模型把左右腕标反时不产生横贯屏幕的误切，轨迹身份保持', () => {
    const e = new GestureEngine();
    play(e, 15, 600, { left: still(L_OUT), right: still(R_OUT) });
    const before = { ...e.hands.left.position! };
    const s = play(e, 15, 600, { left: still(R_OUT), right: still(L_OUT) }, 700);
    expect(s).toEqual([]);
    expect(e.hands.left.position!.x).toBeCloseTo(before.x, -1);
  });

  it('玩家离开后清理轨迹和光标', () => {
    const e = new GestureEngine();
    play(e, 30, 650, { left: still(L_OUT), right: swing(R_OUT, L_OUT) });
    expect(e.hands.right.trail.length).toBeGreaterThan(0);
    e.handleFrame(emptyFrame(700), 700);
    e.tick(1200);
    expect(e.hands.right.trail).toEqual([]);
    expect(e.hands.right.position).toBeNull();
    expect(e.playerVisible(1200, 300)).toBe(false);
  });
});

describe('坐标映射', () => {
  const settle = (mirror: boolean, dx = 0) => {
    const e = new GestureEngine();
    e.configure('medium', mirror);
    e.handleFrame(frame(1, { x: 0.7 + dx, y: 0.4 }, { x: 0.3 + dx, y: 0.4 }, dx), 1);
    return { left: e.hands.left.position!, right: e.hands.right.position! };
  };

  it('镜像开启时，玩家的左手在屏幕左侧', () => {
    const p = settle(true);
    expect(p.left.x).toBeLessThan(960);
    expect(p.right.x).toBeGreaterThan(960);
  });

  it('关闭镜像后左右对调', () => {
    expect(settle(false).left.x).toBeCloseTo(settle(true).right.x);
  });

  it('玩家站偏时，同样的姿势对应同样的画布位置', () => {
    expect(settle(true, 0.2).left.x).toBeCloseTo(settle(true).left.x);
  });
});
