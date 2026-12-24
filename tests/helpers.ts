import type { MotionFrame, Point } from '../shared/types/motion';

/** 站在画面中央的玩家：肩宽 0.15（画面宽），未镜像，因此玩家左侧在画面右边。 */
export const SHOULDER = { left: { x: 0.575, y: 0.45 }, right: { x: 0.425, y: 0.45 } };
export const ASPECT = 4 / 3;

export function frame(timestamp: number, left: Point | null, right: Point | null, dx = 0): MotionFrame {
  const at = (p: Point) => ({ x: p.x + dx, y: p.y, confidence: 0.95 });
  return {
    timestamp,
    aspect: ASPECT,
    left_wrist_x: left?.x ?? 0,
    left_wrist_y: left?.y ?? 0,
    right_wrist_x: right?.x ?? 0,
    right_wrist_y: right?.y ?? 0,
    left_confidence: left ? 0.9 : 0.1,
    right_confidence: right ? 0.9 : 0.1,
    body: {
      left_shoulder: at(SHOULDER.left),
      right_shoulder: at(SHOULDER.right),
      left_elbow: at({ x: 0.62, y: 0.55 }),
      right_elbow: at({ x: 0.38, y: 0.55 }),
    },
  };
}

export const emptyFrame = (timestamp: number): MotionFrame => ({
  ...frame(timestamp, null, null),
  body: null,
});

/** 可复现的随机数。 */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
