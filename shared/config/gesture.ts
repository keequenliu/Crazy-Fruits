import type { Sensitivity } from '../types/game';

export interface GestureConfig {
  /** 低于此置信度的手腕坐标不采用。 */
  minConfidence: number;
  /** 进入挥动状态所需的速度，画布像素/秒。 */
  startSpeed: number;
  /** 低于此速度视为挥动减弱。 */
  endSpeed: number;
  /** 减弱持续多久后结束挥动。 */
  endHoldMs: number;
  /** 判定挥动所需的最小净位移，像素。 */
  minDistance: number;
  /** 判定挥动所需的最短快速运动时长。 */
  minDurationMs: number;
  /** 判定所回看的时间窗口；要能容纳 10 FPS 下的两三帧。 */
  windowMs: number;
  /** 超过此速度的位移视为识别跳变。 */
  maxSpeed: number;
  /** 快速挥动时手腕常因运动模糊丢一两帧，间隔不超过此值就直接连线。 */
  bridgeMs: number;
  /** 超过此时长没有有效坐标，判定该手丢失并清理轨迹。 */
  lostMs: number;
  /** 轨迹点存活时间。 */
  trailMs: number;
  /** 切割线宽度，像素。 */
  bladeWidth: number;
  /** 挥动时刀光往前推算多久，抵消采集和识别的延迟；以及最远推多少像素。 */
  leadMs: number;
  maxLead: number;
  /** One Euro 滤波参数：静止时的截止频率和随速度放开的系数。 */
  filterMinCutoff: number;
  filterBeta: number;
}

export const GESTURE: GestureConfig = {
  minConfidence: 0.5,
  startSpeed: 1300,
  endSpeed: 650,
  endHoldMs: 90,
  minDistance: 130,
  minDurationMs: 40,
  windowMs: 260,
  maxSpeed: 16000,
  bridgeMs: 260,
  lostMs: 380,
  trailMs: 260,
  bladeWidth: 34,
  leadMs: 60,
  maxLead: 170,
  filterMinCutoff: 1.6,
  filterBeta: 0.008,
};

/** 控制区域：以两肩中点为基准，以肩宽为单位，映射到整个画布。 */
export interface RegionConfig {
  /** 区域宽度是肩宽的几倍；越小，手动一点光标就走得越远。 */
  widthInShoulders: number;
  /** 区域中心相对两肩中点上移的距离，单位肩宽。 */
  raiseInShoulders: number;
  /** 游戏中区域跟随玩家的时间常数，越大越稳。 */
  followMs: number;
}

export const REGION: RegionConfig = {
  widthInShoulders: 3.4,
  raiseInShoulders: 0.15,
  followMs: 1500,
};

export const SENSITIVITY: Record<Sensitivity, { label: string; region: number; threshold: number }> = {
  low: { label: '低', region: 1.2, threshold: 1.25 },
  medium: { label: '中', region: 1, threshold: 1 },
  high: { label: '高', region: 0.82, threshold: 0.75 },
};
