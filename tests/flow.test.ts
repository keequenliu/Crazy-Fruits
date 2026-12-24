import { describe, expect, it } from 'vitest';
import { CalibrationFlow } from '../game/gesture/CalibrationFlow';
import { toMotionFrame } from '../game/input/landmarks';
import { sanitizeSettings } from '../game/platform/storage';
import { DEFAULT_SETTINGS } from '../shared/config/game';
import { emptyFrame, frame } from './helpers';

const DOWN = { x: 0.5, y: 0.8 };
const UP = { x: 0.5, y: 0.2 };

describe('体感校准', () => {
  it('按 找到玩家 → 举起双手 → 挥动 → 完成 推进，双手分别确认', () => {
    const f = new CalibrationFlow();
    let t = 0;
    const run = (ms: number, l: typeof UP, r: typeof UP) => {
      for (const end = t + ms; t < end; t += 50) f.onFrame(frame(t, l, r), t);
    };
    run(800, DOWN, DOWN);
    expect(f.step).toBe('raise_hands');
    run(600, UP, DOWN);
    expect(f.raised).toEqual({ left: true, right: false });
    run(600, DOWN, UP);
    expect(f.step).toBe('swing');
    f.onSwing('left');
    expect(f.step).toBe('swing');
    f.onSwing('right');
    expect(f.step).toBe('done');
  });

  it('玩家离开后重新开始', () => {
    const f = new CalibrationFlow();
    for (let t = 0; t < 800; t += 50) f.onFrame(frame(t, DOWN, DOWN), t);
    f.onFrame(emptyFrame(850), 850);
    f.tick(1000);
    expect(f.step).toBe('raise_hands');
    f.tick(3000);
    expect(f.step).toBe('find_player');
  });
});

describe('数据边界', () => {
  it('损坏或过期的设置项回到默认值', () => {
    const s = sanitizeSettings({ sound: false, difficulty: 'insane' as never, renderScale: 3 as never });
    expect(s).toEqual({ ...DEFAULT_SETTINGS, sound: false });
  });

  it('关键点转换：编号正确，画面外的点置信度为 0', () => {
    const marks = Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 0.5, visibility: 0.9 }));
    marks[16] = { x: 1.2, y: 0.5, visibility: 0.9 };
    const f = toMotionFrame(marks, 5, 1.5);
    expect(f.left_wrist_x).toBe(0.15);
    expect(f.left_confidence).toBe(0.9);
    expect(f.right_confidence).toBe(0);
    expect(f.body!.right_shoulder.x).toBe(0.12);
    expect(toMotionFrame(undefined, 5, 1.5).body).toBeNull();
  });
});
