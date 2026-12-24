import { DIFFICULTIES, GAME_HEIGHT, GOLDEN, MODES, RULES } from '../../shared/config/game';
import { GESTURE } from '../../shared/config/gesture';
import type { Difficulty, GameMode, GameResult, PlayerCount } from '../../shared/types/game';
import type { SlashSegment } from '../../shared/types/motion';
import { segmentDistance } from '../collision/geometry';
import { GameTimer } from '../managers/GameTimer';
import { LifeManager } from '../managers/LifeManager';
import { ScoreManager } from '../managers/ScoreManager';
import { Spawner, type SpawnSpec } from '../managers/Spawner';

export interface Target extends SpawnSpec {
  id: number;
  rotation: number;
  /** 已切中的目标不再参与碰撞，保证不会重复计分。 */
  sliced: boolean;
}

export type GameEvent =
  | { type: 'spawn'; target: Target }
  | { type: 'slice'; target: Target; angle: number; gained: number; combo: number }
  | { type: 'multi'; target: Target; count: number; gained: number }
  | { type: 'bomb'; target: Target }
  | { type: 'miss'; target: Target }
  | { type: 'over' };

/** 识别有延迟，水果按最多回退这么久的一段路径参与碰撞。 */
const MAX_REWIND_MS = 120;
/** 炸弹判定半径收窄，擦边不算。 */
const BOMB_HIT_RATIO = 0.8;

/** 三种模式的全部规则，不依赖渲染。 */
export class GameSession {
  readonly targets: Target[] = [];
  readonly score = new ScoreManager();
  /** 靠生命结束的模式才有。 */
  readonly lives: LifeManager | null;
  /** 限时的模式才有。 */
  readonly timer: GameTimer | null;
  elapsedMs = 0;
  bombs = 0;
  over = false;
  private nextId = 1;
  private immuneUntil = 0;
  /** 每只手最近一刀切中的数量，键为玩家加左右手。 */
  private readonly cuts = new Map<string, { count: number; at: number }>();
  private readonly spawner: Spawner;

  constructor(
    readonly mode: GameMode,
    readonly difficulty: Difficulty,
    random: () => number = Math.random,
  ) {
    const spec = DIFFICULTIES[difficulty];
    const { durationMs } = MODES[mode];
    this.lives = durationMs === null ? new LifeManager(spec.lives) : null;
    this.timer = durationMs === null ? null : new GameTimer(durationMs);
    this.spawner = new Spawner(spec, MODES[mode], random);
  }

  update(dtMs: number): GameEvent[] {
    if (this.over) return [];
    const events: GameEvent[] = [];
    const dt = dtMs / 1000;
    this.elapsedMs += dtMs;
    this.score.update(this.elapsedMs);
    this.timer?.add(-dtMs);
    if (this.checkOver(events)) return events;

    for (const t of this.targets) {
      t.x += t.vx * dt;
      t.y += t.vy * dt + 0.5 * RULES.gravity * dt * dt;
      t.vy += RULES.gravity * dt;
      t.rotation += t.spin * dt;
    }
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (t.vy <= 0 || t.y <= GAME_HEIGHT + t.radius) continue;
      this.targets.splice(i, 1);
      // 限时的模式里漏掉水果不惩罚，也不提示。
      if (t.kind === 'bomb' || !this.lives) continue;
      this.score.breakCombo();
      this.lives.lose();
      events.push({ type: 'miss', target: t });
      if (this.checkOver(events)) return events;
    }
    for (const spec of this.spawner.update(this.elapsedMs)) {
      const target: Target = { ...spec, id: this.nextId++, rotation: 0, sliced: false };
      this.targets.push(target);
      events.push({ type: 'spawn', target });
    }
    return events;
  }

  slash(segments: readonly SlashSegment[]): GameEvent[] {
    const events: GameEvent[] = [];
    for (const s of segments) {
      if (this.over) break;
      const angle = Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x);
      for (const t of this.targets) {
        if (t.sliced || !this.hits(s, t)) continue;
        if (t.kind === 'fruit') {
          t.sliced = true;
          const gained = this.score.slice(t.points, this.elapsedMs);
          events.push({ type: 'slice', target: t, angle, gained, combo: this.score.combo });
          if (t.type === GOLDEN.key) this.timer?.add(RULES.goldenBonusMs);
          this.countMulti(s, t, events);
        } else if (this.elapsedMs >= this.immuneUntil) {
          t.sliced = true;
          this.bombs++;
          this.immuneUntil = this.elapsedMs + RULES.bombImmunityMs;
          this.score.breakCombo();
          this.lives?.lose();
          this.timer?.add(-RULES.bombPenaltyMs);
          events.push({ type: 'bomb', target: t });
          if (this.checkOver(events)) break;
        }
      }
    }
    for (let i = this.targets.length - 1; i >= 0; i--) if (this.targets[i].sliced) this.targets.splice(i, 1);
    return events;
  }

  result(playedAt: number, players: PlayerCount): GameResult {
    return {
      mode: this.mode,
      players,
      difficulty: this.difficulty,
      score: this.score.score,
      sliced: this.score.sliced,
      maxCombo: this.score.maxCombo,
      bombs: this.bombs,
      durationMs: Math.round(this.elapsedMs),
      playedAt,
    };
  }

  /** 一刀多切：同一只手短时间内连续切中多个。 */
  private countMulti(s: SlashSegment, target: Target, events: GameEvent[]): void {
    const key = `${s.player}-${s.hand}`;
    const last = this.cuts.get(key);
    const count = last && this.elapsedMs - last.at <= RULES.multiWindowMs ? last.count + 1 : 1;
    this.cuts.set(key, { count, at: this.elapsedMs });
    if (count < RULES.multiFrom || !this.timer) return;
    const gained = RULES.multiBonus * (count - RULES.multiFrom + 1);
    this.score.bonus(gained);
    events.push({ type: 'multi', target, count, gained });
  }

  private hits(s: SlashSegment, t: Target): boolean {
    if (t.kind === 'bomb') return segmentDistance(s.from, s.to, t, t) <= t.radius * BOMB_HIT_RATIO;
    const back = Math.min(s.durationMs, MAX_REWIND_MS) / 1000;
    const past = { x: t.x - t.vx * back, y: t.y - t.vy * back + 0.5 * RULES.gravity * back * back };
    return segmentDistance(s.from, s.to, past, t) <= t.radius + GESTURE.bladeWidth / 2;
  }

  private checkOver(events: GameEvent[]): boolean {
    if (!this.lives?.empty && !this.timer?.expired) return false;
    this.over = true;
    events.push({ type: 'over' });
    return true;
  }
}
