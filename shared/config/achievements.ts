import type { GameMode, GameStats, PlayerCount, ResultGroup } from '../types/game';

/** 全部历史成绩的汇总，成就只由它推出，不另外存储。 */
export interface Progress {
  games: number;
  sliced: number;
  bestCombo: number;
  bestScore: Record<GameMode, number>;
  playedModes: number;
  duoGames: number;
}

export interface AchievementSpec {
  key: string;
  name: string;
  hint: string;
  goal: number;
  value(p: Progress): number;
}

export const ACHIEVEMENTS: readonly AchievementSpec[] = [
  { key: 'first', name: '初试身手', hint: '完成 1 局', goal: 1, value: (p) => p.games },
  { key: 'regular', name: '水果常客', hint: '完成 30 局', goal: 30, value: (p) => p.games },
  { key: 'modes', name: '样样都行', hint: '三种模式都玩过', goal: 3, value: (p) => p.playedModes },
  { key: 'duo', name: '并肩作战', hint: '完成 1 局双人游戏', goal: 1, value: (p) => p.duoGames },
  { key: 'slice500', name: '切菜学徒', hint: '累计切中 500 个', goal: 500, value: (p) => p.sliced },
  { key: 'slice3000', name: '水果大师', hint: '累计切中 3000 个', goal: 3000, value: (p) => p.sliced },
  { key: 'combo25', name: '连击好手', hint: '达成 25 连击', goal: 25, value: (p) => p.bestCombo },
  { key: 'combo100', name: '停不下来', hint: '达成 100 连击', goal: 100, value: (p) => p.bestCombo },
  { key: 'classic', name: '稳如磐石', hint: '经典模式得 1500 分', goal: 1500, value: (p) => p.bestScore.classic },
  { key: 'timed', name: '分秒必争', hint: '限时挑战得 2000 分', goal: 2000, value: (p) => p.bestScore.timed },
  { key: 'frenzy', name: '狂欢之王', hint: '水果狂欢得 6000 分', goal: 6000, value: (p) => p.bestScore.frenzy },
  { key: 'legend', name: '疯狂传说', hint: '累计切中 10000 个', goal: 10000, value: (p) => p.sliced },
];

export const isDone = (a: AchievementSpec, p: Progress): boolean => a.value(p) >= a.goal;

const MODES: readonly GameMode[] = ['classic', 'timed', 'frenzy'];
const PLAYERS: readonly PlayerCount[] = [1, 2];

export function readProgress(stats: (group: ResultGroup) => GameStats): Progress {
  const all = MODES.flatMap((mode) => PLAYERS.map((players) => ({ mode, players, s: stats({ mode, players }) })));
  const sum = (f: (x: (typeof all)[number]) => number) => all.reduce((n, x) => n + f(x), 0);
  const best = (mode: GameMode) => Math.max(...all.filter((x) => x.mode === mode).map((x) => x.s.bestScore));
  return {
    games: sum((x) => x.s.games),
    sliced: sum((x) => x.s.totalSliced),
    bestCombo: Math.max(...all.map((x) => x.s.bestCombo)),
    bestScore: { classic: best('classic'), timed: best('timed'), frenzy: best('frenzy') },
    playedModes: MODES.filter((mode) => all.some((x) => x.mode === mode && x.s.games > 0)).length,
    duoGames: sum((x) => (x.players === 2 ? x.s.games : 0)),
  };
}
