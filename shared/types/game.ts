import type { BackgroundChoice, MusicChoice } from '../config/themes';
import type { BladeKey } from '../config/blades';

export type GameMode = 'classic' | 'timed' | 'frenzy';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Sensitivity = 'low' | 'medium' | 'high';
/** 识别用什么计算：auto 由外壳实测后选更快的一种。 */
export type Acceleration = 'auto' | 'cpu' | 'gpu';
export type PlayerCount = 1 | 2;
export type Rotation = 0 | 90 | 180 | 270;

export interface Settings {
  sound: boolean;
  /** 对局中的背景音乐风格；关闭时首页也不放。 */
  music: MusicChoice;
  background: BackgroundChoice;
  difficulty: Difficulty;
  sensitivity: Sensitivity;
  /** 画面左右镜像。正常情况下应开启：玩家向左挥，光标也向左。 */
  mirror: boolean;
  /** 在系统报告的方向之外，再顺时针旋转摄像头画面的角度。 */
  rotation: Rotation;
  acceleration: Acceleration;
  blade: BladeKey;
  /** 渲染倍率：1 为 1920×1080，2 为 3840×2160。 */
  renderScale: 1 | 2;
  /** 游戏中叠加显示骨骼和帧率。 */
  debug: boolean;
}

export interface GameResult {
  /** 从其他电视同步来的成绩才有，是那台电视的名字。 */
  device?: string;
  mode: GameMode;
  /** 双人时得分和生命共用，是两人合计的成绩。 */
  players: PlayerCount;
  difficulty: Difficulty;
  score: number;
  sliced: number;
  maxCombo: number;
  bombs: number;
  durationMs: number;
  /** Unix 毫秒时间戳。 */
  playedAt: number;
}

/** 一个排行榜：模式加人数。 */
export type ResultGroup = Pick<GameResult, 'mode' | 'players'>;

export interface GameStats {
  games: number;
  bestScore: number;
  totalSliced: number;
  bestCombo: number;
}
