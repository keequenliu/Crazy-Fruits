/** 左右手均指玩家自己的左右手。 */
export type HandId = 'left' | 'right';
export const HANDS: readonly HandId[] = ['left', 'right'];

export interface Point {
  x: number;
  y: number;
}

export interface Keypoint extends Point {
  confidence: number;
}

/**
 * 识别层交给游戏的一帧动作数据，是两侧唯一的约定（设计文档 6.2）。
 * 坐标以摄像头画面左上角为原点，按画面宽高归一化到 0–1，未做镜像。
 */
export interface MotionFrame {
  /** 采集时刻，毫秒，单调递增。 */
  timestamp: number;
  left_wrist_x: number;
  left_wrist_y: number;
  right_wrist_x: number;
  right_wrist_y: number;
  left_confidence: number;
  right_confidence: number;
  /** 画面宽 / 高。 */
  aspect: number;
  /** 肩和肘；没有检测到人时为 null，此时手腕字段无意义。 */
  body: BodyJoints | null;
}

export interface BodyJoints {
  left_shoulder: Keypoint;
  right_shoulder: Keypoint;
  left_elbow: Keypoint;
  right_elbow: Keypoint;
}

/** 有效挥动产生的一段切割线，坐标为游戏画布坐标。 */
export interface SlashSegment {
  /** 玩家序号，从 0 开始。 */
  player: number;
  hand: HandId;
  from: Point;
  to: Point;
  /** 这一段覆盖的时长，毫秒。 */
  durationMs: number;
  /** 按当前速度往前推算的一小段，抵消识别延迟；只用来切水果，不会切到炸弹。 */
  predicted?: boolean;
}
