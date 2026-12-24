import type { HandId } from '../types/motion';
import { ACHIEVEMENTS, isDone, type Progress } from './achievements';

export type BladeKey = 'classic' | 'flame' | 'frost' | 'jade' | 'gold' | 'rainbow';

export interface BladeSpec {
  key: BladeKey;
  name: string;
  /** 左右手的颜色；空表示用默认的左右手颜色，'rainbow' 随时间变色。 */
  colors: Record<HandId, number> | 'rainbow' | null;
  /** 解锁所需的成就；空表示一开始就有。 */
  achievement: string | null;
}

/** 双人时始终用区分玩家的颜色，刀光款式只用于单人。 */
export const BLADES: readonly BladeSpec[] = [
  { key: 'classic', name: '经典', colors: null, achievement: null },
  { key: 'flame', name: '烈焰', colors: { left: 0xff5a1f, right: 0xffa02e }, achievement: 'first' },
  { key: 'frost', name: '寒冰', colors: { left: 0x7fd8ff, right: 0xb9f1ff }, achievement: 'modes' },
  { key: 'jade', name: '翡翠', colors: { left: 0x2ee88a, right: 0xa8ff6b }, achievement: 'slice500' },
  { key: 'gold', name: '黄金', colors: { left: 0xffd23c, right: 0xfff08a }, achievement: 'combo25' },
  { key: 'rainbow', name: '彩虹', colors: 'rainbow', achievement: 'slice3000' },
];

export function isUnlocked(blade: BladeSpec, progress: Progress): boolean {
  const a = ACHIEVEMENTS.find((x) => x.key === blade.achievement);
  return !a || isDone(a, progress);
}
