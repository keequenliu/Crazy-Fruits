import type { Difficulty, GameMode, Settings } from '../types/game';

export const GAME_WIDTH = 1920;
export const GAME_HEIGHT = 1080;

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: 'mix',
  background: 'dojo',
  difficulty: 'normal',
  sensitivity: 'medium',
  mirror: true,
  rotation: 0,
  acceleration: 'auto',
  blade: 'classic',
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
  { key: 'watermelon', name: '西瓜', radius: 108, points: 10, juice: 0xff3b4a },
  { key: 'coconut', name: '椰子', radius: 90, points: 10, juice: 0xf4fbff },
  { key: 'pineapple', name: '菠萝', radius: 100, points: 10, juice: 0xffd93b },
  { key: 'mango', name: '芒果', radius: 84, points: 10, juice: 0xffab1f },
  { key: 'orange', name: '橙子', radius: 80, points: 10, juice: 0xff9a1f },
  { key: 'apple', name: '苹果', radius: 80, points: 10, juice: 0xffefb0 },
  { key: 'peach', name: '桃子', radius: 80, points: 10, juice: 0xffb06a },
  { key: 'pear', name: '梨', radius: 82, points: 10, juice: 0xf0f0a0 },
  { key: 'banana', name: '香蕉', radius: 88, points: 10, juice: 0xffee90 },
  { key: 'lemon', name: '柠檬', radius: 72, points: 15, juice: 0xffe94a },
  { key: 'kiwi', name: '猕猴桃', radius: 70, points: 15, juice: 0x9bdc3c },
  { key: 'strawberry', name: '草莓', radius: 72, points: 15, juice: 0xff2d3f },
  // 美国特色水果：原产北美，或以加州、华盛顿州等地出产闻名。
  { key: 'blueberry', name: '蓝莓', radius: 70, points: 15, juice: 0x6a5cff },
  { key: 'cranberry', name: '蔓越莓', radius: 68, points: 15, juice: 0xe0143c },
  { key: 'grape', name: '康科德葡萄', radius: 88, points: 10, juice: 0x9a4dff },
  { key: 'pawpaw', name: '泡泡果', radius: 80, points: 15, juice: 0xffd66a },
  { key: 'cherry', name: '车厘子', radius: 84, points: 15, juice: 0xc8102e },
  { key: 'avocado', name: '加州牛油果', radius: 82, points: 10, juice: 0xb7d84b },
];

/** 限时模式里偶尔出现的特殊水果，切中后立即生效。 */
export type SpecialKey = 'golden' | 'freeze' | 'storm' | 'double';
export const SPECIALS: Record<SpecialKey, FruitSpec & { effect: string }> = {
  golden: { key: 'golden', name: '金苹果', radius: 72, points: 30, juice: 0xffd23c, effect: '+3 秒' },
  freeze: { key: 'freeze', name: '冰冻果', radius: 76, points: 10, juice: 0x9be8ff, effect: '时间变慢！' },
  storm: { key: 'storm', name: '风暴果', radius: 76, points: 10, juice: 0xff7ad9, effect: '水果雨！' },
  double: { key: 'double', name: '双倍果', radius: 76, points: 10, juice: 0xb98cff, effect: '双倍得分！' },
};
/** 限时模式最后出场的巨型水果，可以反复切。 */
export const GIANT: FruitSpec = { key: 'giant', name: '巨型南瓜', radius: 170, points: 5, juice: 0xff9a2e };
export const ALL_FRUITS: readonly FruitSpec[] = [...FRUITS, ...Object.values(SPECIALS), GIANT];

export const BOMB_RADIUS = 74;

export interface ModeSpec {
  label: string;
  summary: string;
  /** 倒计时长度；null 表示不限时，靠生命结束。 */
  durationMs: number | null;
  /** 相对难度设定的调整：两波间隔的倍数、每波增加的水果数、炸弹概率的倍数；每波带一个特殊水果的概率。 */
  intervalScale: number;
  extraPerWave: number;
  bombScale: number;
  specialChance: number;
  specials: readonly SpecialKey[];
}

export const MODES: Record<GameMode, ModeSpec> = {
  classic: {
    label: '经典模式',
    summary: '漏水果、切炸弹都会扣心\n心用完就结束',
    durationMs: null,
    intervalScale: 1,
    extraPerWave: 0,
    bombScale: 1,
    specialChance: 0,
    specials: [],
  },
  timed: {
    label: '限时挑战',
    summary: '60 秒内拿最高分\n特殊水果有惊喜，炸弹减时间',
    durationMs: 60_000,
    intervalScale: 0.75,
    extraPerWave: 1,
    bombScale: 1,
    specialChance: 0.4,
    specials: ['golden', 'freeze', 'storm', 'double'],
  },
  frenzy: {
    label: '水果狂欢',
    summary: '45 秒水果雨，没有炸弹\n一刀多切有额外奖励',
    durationMs: 45_000,
    intervalScale: 0.42,
    extraPerWave: 3,
    bombScale: 0,
    specialChance: 0.16,
    specials: ['golden', 'freeze', 'double'],
  },
};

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
  /** 暴击：概率和加分。 */
  criticalChance: 0.07,
  criticalBonus: 20,
  /** 靠生命的模式里，每得这么多分补一颗心。 */
  lifeEvery: 500,
  /** 特殊水果的效果时长；冰冻时一切按这个倍数变慢。 */
  freezeMs: 5000,
  freezeScale: 0.4,
  doubleMs: 8000,
  stormMs: 4000,
  stormIntervalMs: 170,
  /** 巨型水果的停留时间、同一只手两次计分的最短间隔、最多切几刀。 */
  finaleMs: 4500,
  giantHitMs: 90,
  giantMaxHits: 40,
  /** 切中金苹果增加、限时挑战中切到炸弹减少的时间。 */
  goldenBonusMs: 3000,
  bombPenaltyMs: 5000,
  /** 同一只手在这段时间内连续切中，算一刀多切；从第几个开始有奖励，每个加多少分。 */
  multiWindowMs: 300,
  multiFrom: 3,
  multiBonus: 10,
  /** 开局先等一会儿再抛第一波。 */
  firstWaveMs: 600,
} as const;
