import { describe, expect, it } from 'vitest';
import { GameSession, type GameEvent, type Target } from '../game/core/GameSession';
import { segmentDistance } from '../game/collision/geometry';
import { DIFFICULTIES, GAME_WIDTH, RULES } from '../shared/config/game';
import type { Difficulty, GameMode } from '../shared/types/game';
import type { SlashSegment } from '../shared/types/motion';
import { seeded } from './helpers';

const cut = (x: number, y: number): SlashSegment => ({
  player: 0, hand: 'right', from: { x: x - 200, y }, to: { x: x + 200, y }, durationMs: 0,
});
const place = (s: GameSession, over: Partial<Target>): Target => {
  const t: Target = {
    id: 1000 + s.targets.length, kind: 'fruit', type: 'apple', radius: 80, points: 10,
    x: 900, y: 500, vx: 0, vy: 0, spin: 0, rotation: 0, sliced: false, ...over,
  };
  s.targets.push(t);
  return t;
};
/** 随机数固定为 0.5：不会暴击，结果可预期。 */
const game = (mode: GameMode, difficulty: Difficulty) => new GameSession(mode, difficulty, () => 0.5);
const types = (e: GameEvent[]) => e.map((x) => x.type);

describe('碰撞几何', () => {
  it('相交为 0，平行为间距', () => {
    const p = (x: number, y: number) => ({ x, y });
    expect(segmentDistance(p(0, 0), p(10, 10), p(0, 10), p(10, 0))).toBe(0);
    expect(segmentDistance(p(0, 0), p(10, 0), p(0, 5), p(10, 5))).toBe(5);
    expect(segmentDistance(p(0, 0), p(0, 0), p(3, 4), p(3, 4))).toBe(5);
  });
});

describe('经典模式规则', () => {
  it('一刀切中多个水果，每个只计一次分', () => {
    const s = game('classic', 'normal');
    place(s, { x: 800 });
    place(s, { x: 1000 });
    expect(types(s.slash([cut(900, 500), cut(900, 500)]))).toEqual(['slice', 'slice']);
    expect(s.score.score).toBe(20);
    expect(s.score.combo).toBe(2);
    expect(s.targets).toHaveLength(0);
  });

  it('第 3 连击起有奖励，超时后连击中断', () => {
    const s = game('classic', 'normal');
    for (let i = 0; i < 3; i++) {
      place(s, {});
      s.slash([cut(900, 500)]);
      // 隔开一点，不算一刀多切。
      s.elapsedMs += RULES.multiWindowMs + 1;
    }
    expect(s.score.score).toBe(10 + 10 + 15);
    s.score.update(s.elapsedMs + RULES.comboWindowMs + 1);
    expect(s.score.combo).toBe(0);
    expect(s.score.maxCombo).toBe(3);
  });

  it('没碰到的不算切中', () => {
    const s = game('classic', 'normal');
    place(s, { y: 700 });
    expect(s.slash([cut(900, 500)])).toEqual([]);
  });

  it('快速下落的水果按识别延迟回溯，不会因慢几十毫秒而切空', () => {
    const s = game('classic', 'normal');
    place(s, { y: 620, vy: 1200 });
    expect(s.slash([cut(900, 500)])).toEqual([]);
    expect(types(s.slash([{ ...cut(900, 500), durationMs: 100 }]))).toEqual(['slice']);
  });

  it('切到炸弹扣一颗心并中断连击；短时间内不连扣', () => {
    const s = game('classic', 'normal');
    place(s, { kind: 'bomb', type: 'bomb', points: 0 });
    place(s, { kind: 'bomb', type: 'bomb', points: 0, x: 1000 });
    expect(types(s.slash([cut(900, 500)]))).toEqual(['bomb']);
    expect(s.lives!.lives).toBe(DIFFICULTIES.normal.lives - 1);
    expect(s.bombs).toBe(1);
  });

  it('漏掉水果扣心，漏掉炸弹不扣，心用完结束', () => {
    const s = game('classic', 'hard');
    place(s, { kind: 'bomb', type: 'bomb', y: 1300, vy: 100 });
    s.update(1);
    expect(s.lives!.lives).toBe(3);
    for (let i = 0; i < 3; i++) place(s, { y: 1300, vy: 100 });
    expect(types(s.update(1))).toEqual(['miss', 'miss', 'miss', 'over']);
    expect(s.over).toBe(true);
    expect(s.update(16)).toEqual([]);
    expect(s.slash([cut(900, 500)])).toEqual([]);
  });

  it.each(['easy', 'normal', 'hard'] as const)('%s：水果都会飞到可切高度且不出左右边界', (difficulty) => {
    const s = new GameSession('classic', difficulty, seeded(7));
    const top = new Map<number, number>();
    for (let ms = 0; ms < 180_000; ms += 16) {
      s.lives!.lives = 99;
      s.update(16);
      for (const t of s.targets) {
        expect(t.x).toBeGreaterThan(t.radius);
        expect(t.x).toBeLessThan(GAME_WIDTH - t.radius);
        top.set(t.id, Math.min(top.get(t.id) ?? Infinity, t.y));
      }
    }
    const done = [...top].filter(([id]) => !s.targets.some((t) => t.id === id)).map(([, y]) => y);
    expect(done.length).toBeGreaterThan(80);
    expect(Math.min(...done)).toBeGreaterThan(150);
    expect(Math.max(...done)).toBeLessThan(500);
  });

  it('不操作时一局会自然结束', () => {
    const s = new GameSession('classic', 'normal', seeded(1));
    let ms = 0;
    while (!s.over && ms < 120_000) {
      s.update(16);
      ms += 16;
    }
    expect(s.over).toBe(true);
    expect(s.result(123, 2)).toMatchObject({ mode: 'classic', players: 2, score: 0, playedAt: 123 });
  });
});

describe('限时挑战与水果狂欢', () => {
  it('倒计时结束后结束，漏掉水果不惩罚', () => {
    const s = new GameSession('timed', 'normal', seeded(3));
    expect(s.lives).toBeNull();
    const seen = new Set<string>();
    let ms = 0;
    while (!s.over) {
      for (const e of s.update(16)) seen.add(e.type);
      ms += 16;
    }
    expect(ms).toBeCloseTo(60_000 + RULES.finaleMs, -2);
    expect(seen.has('miss')).toBe(false);
  });

  it('金苹果高分并加时间，炸弹减时间且中断连击', () => {
    const s = game('timed', 'normal');
    place(s, { type: 'golden', points: 30 });
    s.slash([cut(900, 500)]);
    expect(s.score.score).toBe(30);
    expect(s.timer!.remainingMs).toBe(63_000);
    place(s, { kind: 'bomb', type: 'bomb', points: 0 });
    s.slash([cut(900, 500)]);
    expect(s.timer!.remainingMs).toBe(58_000);
    expect(s.score.combo).toBe(0);
    expect(s.over).toBe(false);
  });

  it('时间到后巨型水果出场，可以反复切，同一只手有最短间隔', () => {
    const s = game('timed', 'normal');
    s.timer!.remainingMs = 2000;
    place(s, { kind: 'bomb', type: 'bomb', points: 0 });
    place(s, { kind: 'bomb', type: 'bomb', points: 0, x: 300 });
    expect(types(s.slash([cut(900, 500)]))).toEqual(['bomb', 'spawn', 'finale']);
    for (let ms = 0; ms < 1000; ms += 16) s.update(16);
    expect(s.targets.map((t) => t.kind)).toEqual(['giant']);
    const giant = s.targets[0];
    const hit = cut(giant.x, giant.y);
    expect(types(s.slash([hit, hit, { ...hit, hand: 'left' }]))).toEqual(['giant', 'giant']);
    expect(s.over).toBe(false);
    for (let ms = 0; ms < RULES.finaleMs; ms += 16) s.update(16);
    expect(s.over).toBe(true);
  });

  it('冰冻让水果和倒计时变慢，双倍期间得分翻倍，水果雨不带炸弹', () => {
    const s = game('timed', 'normal');
    place(s, { type: 'freeze' });
    expect(types(s.slash([cut(900, 500)]))).toEqual(['slice', 'special']);
    const left = s.timer!.remainingMs;
    s.update(1000);
    expect(left - s.timer!.remainingMs).toBeCloseTo(1000 * RULES.freezeScale);
    const d = game('timed', 'normal');
    place(d, { type: 'double' });
    d.slash([cut(900, 500)]);
    place(d, {});
    expect(d.slash([cut(900, 500)])[0]).toMatchObject({ type: 'slice', gained: 20 });
    const r = game('timed', 'normal');
    place(r, { type: 'storm' });
    r.slash([cut(900, 500)]);
    let rain = 0;
    for (let ms = 0; ms < 500; ms += 16) for (const e of r.update(16)) if (e.type === 'spawn') rain += e.target.kind === 'fruit' ? 1 : 99;
    expect(rain).toBeGreaterThanOrEqual(3);
    expect(rain).toBeLessThan(10);
  });

  it('暴击加分；经典模式分数够了补心，但不超过上限', () => {
    const s = new GameSession('classic', 'normal', () => 0);
    place(s, {});
    expect(s.slash([cut(900, 500)])[0]).toMatchObject({ critical: true, gained: 10 + RULES.criticalBonus });
    const c = game('classic', 'normal');
    place(c, { points: RULES.lifeEvery });
    expect(types(c.slash([cut(900, 500)]))).toEqual(['slice']);
    c.lives!.lose();
    place(c, { points: RULES.lifeEvery });
    expect(types(c.slash([cut(900, 500)]))).toEqual(['slice', 'life']);
    expect(c.lives!.lives).toBe(DIFFICULTIES.normal.lives);
  });

  it('推算的刀尖能切水果，但不会切到炸弹；得分记在切中的玩家名下', () => {
    const s = game('classic', 'normal');
    place(s, { x: 800 });
    place(s, { kind: 'bomb', type: 'bomb', points: 0, x: 1000 });
    expect(types(s.slash([{ ...cut(900, 500), predicted: true, player: 1 }]))).toEqual(['slice']);
    expect(s.playerScores).toEqual([0, 10]);
  });

  it('狂欢没有炸弹，水果明显更密', () => {
    const count = (mode: 'classic' | 'frenzy') => {
      const s = new GameSession(mode, 'normal', seeded(5));
      let fruits = 0;
      for (let ms = 0; ms < 40_000; ms += 16) {
        if (s.lives) s.lives.lives = 99;
        for (const e of s.update(16)) {
          if (e.type !== 'spawn') continue;
          if (mode === 'frenzy') expect(e.target.kind).toBe('fruit');
          if (e.target.kind === 'fruit') fruits++;
        }
      }
      return fruits;
    };
    expect(count('frenzy')).toBeGreaterThan(count('classic') * 3);
  });

  it('一刀切中 3 个有奖励，只算同一只手', () => {
    const three = (segments: SlashSegment[]) => {
      const s = game('classic', 'normal');
      [760, 900, 1040].forEach((x) => place(s, { x }));
      return types(s.slash(segments)).filter((t) => t === 'multi').length;
    };
    expect(three([cut(900, 500)])).toBe(1);
    const narrow = (x: number, player: number) => ({ ...cut(x, 500), from: { x, y: 480 }, to: { x, y: 520 }, player });
    expect(three([narrow(760, 0), narrow(900, 0), narrow(1040, 1)])).toBe(0);
  });
});
