import { BLADES } from '../../shared/config/blades';
import { DEFAULT_SETTINGS } from '../../shared/config/game';
import { BACKGROUNDS } from '../../shared/config/themes';
import type { NativeApi, Storage } from '../../shared/interfaces/platform';
import type { GameResult, GameStats, ResultGroup, Settings } from '../../shared/types/game';

const SETTINGS_KEY = 'crazy-fruits.settings';
const RESULTS_KEY = 'crazy-fruits.results';
const MAX_RESULTS = 200;

function parse<T>(json: string | null, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

/** 电视端：由外壳存入 SQLite。 */
export class NativeStorage implements Storage {
  constructor(private readonly api: NativeApi) {}
  loadSettings = () => parse<Partial<Settings>>(this.api.loadSettings(), {});
  saveSettings = (s: Settings) => this.api.saveSettings(JSON.stringify(s));
  saveResult = (r: GameResult) => this.api.saveResult(JSON.stringify(r));
  topResults = (limit: number, { mode, players }: ResultGroup) =>
    parse<GameResult[]>(this.api.topResults(limit, mode, players), []);
  stats = ({ mode, players }: ResultGroup) =>
    parse<GameStats>(this.api.stats(mode, players), { games: 0, bestScore: 0, totalSliced: 0, bestCombo: 0 });
}

/** 浏览器端：localStorage。 */
export class WebStorage implements Storage {
  loadSettings = () => parse<Partial<Settings>>(localStorage.getItem(SETTINGS_KEY), {});
  saveSettings = (s: Settings) => localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));

  saveResult = (r: GameResult) => {
    const all = [...this.all(), r].sort(byScore).slice(0, MAX_RESULTS);
    localStorage.setItem(RESULTS_KEY, JSON.stringify(all));
  };

  topResults = (limit: number, group: ResultGroup) => this.of(group).sort(byScore).slice(0, limit);

  stats = (group: ResultGroup): GameStats => {
    const all = this.of(group);
    return {
      games: all.length,
      bestScore: Math.max(0, ...all.map((r) => r.score)),
      totalSliced: all.reduce((n, r) => n + r.sliced, 0),
      bestCombo: Math.max(0, ...all.map((r) => r.maxCombo)),
    };
  };

  /** 早期版本的成绩没有人数，都是单人。 */
  private of({ mode, players }: ResultGroup): GameResult[] {
    return this.all().filter((r) => r.mode === mode && (r.players ?? 1) === players);
  }

  private all(): GameResult[] {
    return parse<GameResult[]>(localStorage.getItem(RESULTS_KEY), []);
  }
}

const byScore = (a: GameResult, b: GameResult) => b.score - a.score || b.playedAt - a.playedAt;

const ALLOWED: { [K in keyof Settings]: readonly Settings[K][] } = {
  sound: [true, false],
  music: ['mix', 'sport', 'kungfu', 'off'],
  background: [...BACKGROUNDS.map((b) => b.key), 'random'],
  difficulty: ['easy', 'normal', 'hard'],
  sensitivity: ['low', 'medium', 'high'],
  mirror: [true, false],
  rotation: [0, 90, 180, 270],
  acceleration: ['auto', 'cpu', 'gpu'],
  blade: BLADES.map((b) => b.key),
  renderScale: [1, 2],
  debug: [true, false],
};

/** 存储里的值可能来自旧版本或已损坏，逐项校验，不合法的用默认值。 */
export function sanitizeSettings(raw: Partial<Settings>): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  const copy = <K extends keyof Settings>(key: K) => {
    const value = raw[key];
    if (value !== undefined && ALLOWED[key].includes(value as Settings[K])) out[key] = value as Settings[K];
  };
  (Object.keys(ALLOWED) as (keyof Settings)[]).forEach(copy);
  return out;
}
