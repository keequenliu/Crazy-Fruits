import type { Difficulty, Settings } from '../types/game';

export const GAME_WIDTH = 1920;
export const GAME_HEIGHT = 1080;

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  difficulty: 'normal',
  sensitivity: 'medium',
  mirror: true,
  rotation: 0,
  acceleration: 'auto',
  renderScale: 1,
  debug: false,
};

export interface FruitSpec {
  key: string;
  name: string;
  radius: number;
  points: number;
  /** 汁液颜色。 */
  juice: number;
}

export const FRUITS: readonly FruitSpec[] = [
  { key: 'watermelon', name: '西瓜', radius: 104, points: 10, juice: 0xff4d5e },
  { key: 'orange', name: '橙子', radius: 80, points: 10, juice: 0xffa21f },
  { key: 'apple', name: '苹果', radius: 80, points: 10, juice: 0xfff0b8 },
  { key: 'peach', name: '桃子', radius: 78, points: 10, juice: 0xffb08a },
  { key: 'lemon', name: '柠檬', radius: 68, points: 15, juice: 0xffe94a },
  { key: 'kiwi', name: '猕猴桃', radius: 66, points: 15, juice: 0x9bdc3c },
];

export const BOMB_RADIUS = 74;

export interface DifficultySpec {
  label: string;
  lives: number;
  /** 两波之间的间隔，毫秒：开局值和最终值。 */
  waveIntervalMs: readonly [number, number];
  /** 一波最多的水果数：开局值和最终值。 */
  maxPerWave: readonly [number, number];
  /** 每波出现炸弹的概率：开局值和最终值。 */
  bombChance: readonly [number, number];
  /** 从开局值过渡到最终值所用的时长。 */
  rampMs: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultySpec> = {
  easy: {
    label: '简单',
    lives: 7,
    waveIntervalMs: [2600, 1700],
    maxPerWave: [1, 3],
    bombChance: [0.05, 0.2],
    rampMs: 120_000,
  },
  normal: {
    label: '标准',
    lives: 5,
    waveIntervalMs: [2200, 1200],
    maxPerWave: [2, 4],
    bombChance: [0.12, 0.35],
    rampMs: 90_000,
  },
  hard: {
    label: '困难',
    lives: 3,
    waveIntervalMs: [1700, 850],
    maxPerWave: [2, 5],
    bombChance: [0.25, 0.5],
    rampMs: 60_000,
  },
};

export const RULES = {
  /** 重力，像素/秒²。 */
  gravity: 900,
  /** 两次切中间隔不超过这个时长即算连击。 */
  comboWindowMs: 1200,
  /** 从第几连击开始有奖励分。 */
  comboBonusFrom: 3,
  comboBonusStep: 5,
  comboBonusMax: 30,
  /** 切中炸弹后短暂免疫，避免一次挥动连扣两条命。 */
  bombImmunityMs: 900,
  /** 开局先等一会儿再抛第一波。 */
  firstWaveMs: 600,
} as const;
