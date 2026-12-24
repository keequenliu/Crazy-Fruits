import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, isDone, readProgress } from '../shared/config/achievements';
import { BLADES, isUnlocked } from '../shared/config/blades';
import { DwellSelector } from '../game/input/DwellSelector';
import type { Point } from '../shared/types/motion';

const box = (x: number) => ({ contains: (p: Point) => Math.abs(p.x - x) < 50 });
const at = (x: number): Point => ({ x, y: 0 });

describe('手停在按钮上选择', () => {
  const a = box(100);
  const b = box(300);
  const run = (d: DwellSelector<ReturnType<typeof box>>, x: number, from: number, ms: number) => {
    for (let t = from; t < from + ms; t += 16) {
      const hit = d.update([at(x)], [a, b], t, 16);
      if (hit) return hit;
    }
    return null;
  };

  it('停留一秒按下一次，之后要先移开', () => {
    const d = new DwellSelector<ReturnType<typeof box>>();
    expect(run(d, 200, 0, 50)).toBeNull();
    expect(run(d, 100, 50, 900)).toBeNull();
    expect(run(d, 100, 950, 300)).toBe(a);
    expect(run(d, 100, 1250, 3000)).toBeNull();
  });

  it('页面打开时手已经在按钮上不会误按；中途换按钮重新计时', () => {
    const d = new DwellSelector<ReturnType<typeof box>>();
    expect(run(d, 100, 0, 3000)).toBeNull();
    run(d, 200, 3000, 400);
    expect(run(d, 100, 3400, 700)).toBeNull();
    expect(run(d, 300, 4100, 700)).toBeNull();
    expect(run(d, 300, 4800, 500)).toBe(b);
  });
});

describe('成就与刀光', () => {
  it('由历史成绩推出，刀光随成就解锁', () => {
    const none = readProgress(() => ({ games: 0, bestScore: 0, totalSliced: 0, bestCombo: 0 }));
    expect(ACHIEVEMENTS.some((x) => isDone(x, none))).toBe(false);
    expect(BLADES.filter((x) => isUnlocked(x, none)).map((x) => x.key)).toEqual(['classic']);
    const some = readProgress(({ mode, players }) =>
      mode === 'timed' && players === 2
        ? { games: 1, bestScore: 2500, totalSliced: 600, bestCombo: 16 }
        : { games: 0, bestScore: 0, totalSliced: 0, bestCombo: 0 },
    );
    expect(ACHIEVEMENTS.filter((x) => isDone(x, some)).map((x) => x.key)).toEqual(['first', 'duo', 'slice500', 'combo15', 'timed']);
    expect(BLADES.filter((x) => isUnlocked(x, some)).map((x) => x.key)).toEqual(['classic', 'flame', 'jade', 'gold']);
  });

  it('每个刀光的解锁条件都存在', () => {
    for (const x of BLADES) if (x.achievement) expect(ACHIEVEMENTS.map((a) => a.key)).toContain(x.achievement);
  });
});
