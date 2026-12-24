import type { Keypoint, MotionFrame } from '../../shared/types/motion';

export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

/** MediaPipe Pose 的关键点编号；安卓端 MotionFrames.kt 使用同一组。 */
const INDEX = {
  left_shoulder: 11,
  right_shoulder: 12,
  left_elbow: 13,
  right_elbow: 14,
  left_wrist: 15,
  right_wrist: 16,
} as const;

/** 画面外的点是模型猜的，不可信。 */
function confidence(p: Landmark): number {
  return p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ? 0 : (p.visibility ?? 0);
}

export function toMotionFrame(landmarks: readonly Landmark[] | undefined, timestamp: number, aspect: number): MotionFrame {
  const point = (key: keyof typeof INDEX): Keypoint => {
    const p = landmarks![INDEX[key]];
    return { x: p.x, y: p.y, confidence: confidence(p) };
  };
  if (!landmarks) {
    return {
      timestamp,
      aspect,
      left_wrist_x: 0,
      left_wrist_y: 0,
      right_wrist_x: 0,
      right_wrist_y: 0,
      left_confidence: 0,
      right_confidence: 0,
      body: null,
    };
  }
  const l = point('left_wrist');
  const r = point('right_wrist');
  return {
    timestamp,
    aspect,
    left_wrist_x: l.x,
    left_wrist_y: l.y,
    right_wrist_x: r.x,
    right_wrist_y: r.y,
    left_confidence: l.confidence,
    right_confidence: r.confidence,
    body: {
      left_shoulder: point('left_shoulder'),
      right_shoulder: point('right_shoulder'),
      left_elbow: point('left_elbow'),
      right_elbow: point('right_elbow'),
    },
  };
}
