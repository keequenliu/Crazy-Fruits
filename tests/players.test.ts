import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerTracker } from '../game/gesture/PlayerTracker';
import { WebStorage } from '../game/platform/storage';
import type { GameResult, PlayerCount } from '../shared/types/game';
import type { MotionFrame } from '../shared/types/motion';
import { frame } from './helpers';

const LEFT = { x: 0.62, y: 0.6 };
const RIGHT = { x: 0.38, y: 0.6 };
/** 屏幕左侧的人：画面未镜像，因此在画面右边（+dx）。 */
const SCREEN_LEFT = 0.25;
const SCREEN_RIGHT = -0.25;

/** 整个人平移 dx，手腕跟着身体走；swing 让右手快速横移。 */
function person(t: number, dx: number, swing = 0): MotionFrame {
  return frame(t, { x: LEFT.x + dx, y: LEFT.y }, { x: RIGHT.x + dx + swing, y: RIGHT.y }, dx);
}

function two(): PlayerTracker {
  const tracker = new PlayerTracker();
  tracker.setCount(2);
  return tracker;
}

/** 各玩家位当前身体中心的画面横坐标。 */
const centers = (t: PlayerTracker) =>
  t.players.map((p) => {
    const b = p.lastFrame?.body;
    return b ? (b.left_shoulder.x + b.right_shoulder.x) / 2 - 0.5 : null;
  });

describe('两名玩家', () => {
  it('不论模型按什么顺序给出，左边的人始终是 0 号', () => {
    const t = two();
    for (let ms = 0; ms < 1000; ms += 100) {
      const people = [person(ms + 1, SCREEN_LEFT), person(ms + 1, SCREEN_RIGHT)];
      t.handleFrames(ms % 200 ? people : people.reverse(), ms);
      expect(centers(t)[0]).toBeCloseTo(SCREEN_LEFT);
      expect(centers(t)[1]).toBeCloseTo(SCREEN_RIGHT);
    }
  });

  it('先来的人站在右边，第二人从左边加入后按左右重新排好，并通知校准重来', () => {
    const t = two();
    t.handleFrames([person(1, SCREEN_RIGHT)], 0);
    expect(centers(t)[0]).toBeCloseTo(SCREEN_RIGHT);
    const epoch = t.epoch(0);
    t.handleFrames([person(100, SCREEN_RIGHT), person(100, SCREEN_LEFT)], 100);
    expect(centers(t)[0]).toBeCloseTo(SCREEN_LEFT);
    expect(centers(t)[1]).toBeCloseTo(SCREEN_RIGHT);
    expect(t.epoch(0)).toBeGreaterThan(epoch);
  });

  it('四只手互不影响：只有一人挥手时，另一人不产生切割线', () => {
    const t = two();
    const slashes = [0, 0];
    for (let ms = 0; ms <= 1200; ms += 66) {
      const swing = 0.34 * Math.max(0, Math.min(1, (ms - 400) / 300));
      t.handleFrames([person(ms + 1, SCREEN_LEFT), person(ms + 1, SCREEN_RIGHT, swing)], ms);
      t.players.forEach((p, i) => (slashes[i] += p.takeSlashes().length));
    }
    expect(slashes[0]).toBe(0);
    expect(slashes[1]).toBeGreaterThan(0);
  });

  it('两人同样的姿势，光标各在自己一侧', () => {
    const t = two();
    t.handleFrames([person(1, SCREEN_LEFT), person(1, SCREEN_RIGHT)], 0);
    const mid = t.players.map((p) => (p.hands.left.position!.x + p.hands.right.position!.x) / 2);
    expect(mid[0]).toBeLessThan(800);
    expect(mid[1]).toBeGreaterThan(1120);
  });

  it('一人短暂被挡住，回来后仍是原来的玩家；离开够久后位置让给新人', () => {
    const t = two();
    t.handleFrames([person(1, SCREEN_LEFT), person(1, SCREEN_RIGHT)], 0);
    t.handleFrames([person(500, SCREEN_RIGHT)], 500);
    expect(t.visible(500, 100)).toBe(1);
    const epoch = t.epoch(0);
    t.handleFrames([person(900, SCREEN_RIGHT), person(900, SCREEN_LEFT)], 900);
    expect(t.epoch(0)).toBe(epoch);
    for (let ms = 1000; ms < 3000; ms += 100) t.handleFrames([person(ms, SCREEN_RIGHT)], ms);
    t.handleFrames([person(3000, SCREEN_RIGHT), person(3000, SCREEN_LEFT)], 3000);
    expect(t.epoch(0)).toBeGreaterThan(epoch);
    expect(centers(t)[0]).toBeCloseTo(SCREEN_LEFT);
  });

  it('同一个人被报两次时只算一人', () => {
    const t = two();
    t.handleFrames([person(1, 0), person(1, 0.01)], 0);
    expect(t.visible(0, 100)).toBe(1);
  });

  it('单人模式控制整个画布，且只跟踪一人', () => {
    const t = new PlayerTracker();
    t.setCount(1);
    t.handleFrames([person(1, 0), person(1, SCREEN_LEFT)], 0);
    expect(t.players).toHaveLength(1);
    const { left, right } = t.players[0].hands;
    expect((left.position!.x + right.position!.x) / 2).toBeCloseTo(960);
  });
});

describe('单双人成绩', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
    });
  });

  it('分开排名，旧成绩算单人', () => {
    const s = new WebStorage();
    const result = (score: number, players?: PlayerCount) =>
      ({ mode: 'classic', players, difficulty: 'normal', score, sliced: 1, maxCombo: 1, bombs: 0, durationMs: 1, playedAt: score }) as GameResult;
    s.saveResult(result(10));
    s.saveResult(result(20, 1));
    s.saveResult(result(300, 2));
    expect(s.stats({ mode: 'classic', players: 1 })).toMatchObject({ games: 2, bestScore: 20 });
    expect(s.stats({ mode: 'timed', players: 1 }).games).toBe(0);
    expect(s.topResults(5, { mode: 'classic', players: 2 }).map((r) => r.score)).toEqual([300]);
  });
});
