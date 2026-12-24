import { DIFFICULTIES, GAME_HEIGHT, GAME_WIDTH, GIANT, MODES, RULES, SPECIALS, type SpecialKey } from '../../shared/config/game';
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
  | { type: 'slice'; target: Target; angle: number; gained: number; combo: number; critical: boolean }
  /** 特殊水果生效。 */
  | { type: 'special'; target: Target; special: SpecialKey }
  /** 得分够了，补一颗心。 */
  | { type: 'life' }
  /** 时间到，巨型水果出场；之后每切中一刀一个 giant。 */
  | { type: 'finale' }
  | { type: 'giant'; target: Target; angle: number; count: number; gained: number }
  | { type: 'multi'; target: Target; count: number; gained: number }
  | { type: 'bomb'; target: Target }
  | { type: 'miss'; target: Target }
  | { type: 'over' };

/** 识别有延迟，水果按最多回退这么久的一段路径参与碰撞。 */
const MAX_REWIND_MS = 120;
/** 炸弹判定半径收窄，擦边不算。 */
const BOMB_HIT_RATIO = 0.8;
const GIANT_Y = GAME_HEIGHT * 0.52;

/** 三种模式的全部规则，不依赖渲染。 */
export class GameSession {
  readonly targets: Target[] = [];
  readonly score = new ScoreManager();
  /** 靠生命结束的模式才有。 */
  readonly lives: LifeManager | null;
  /** 限时的模式才有。 */
  readonly timer: GameTimer | null;
  /** 每名玩家切出的分数，双人时比较用。 */
  readonly playerScores = [0, 0];
  /** 真实经过的时间；冰冻时水果和倒计时走得比它慢。 */
  elapsedMs = 0;
  bombs = 0;
  over = false;
  private worldMs = 0;
  private freezeUntil = 0;
  private doubleUntil = 0;
  private stormUntil = 0;
  private nextStormAt = 0;
  private nextLifeAt: number = RULES.lifeEvery;
  private giant: Target | null = null;
  private giantHits = 0;
  private finaleEndsAt = 0;
  private readonly giantHitAt = new Map<string, number>();
  private nextId = 1;
  private immuneUntil = 0;
  /** 每只手最近一刀切中的数量，键为玩家加左右手。 */
  private readonly cuts = new Map<string, { count: number; at: number }>();
  private readonly spawner: Spawner;

  constructor(
    readonly mode: GameMode,
    readonly difficulty: Difficulty,
    private readonly random: () => number = Math.random,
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
    this.elapsedMs += dtMs;
    const worldMs = dtMs * (this.frozen ? RULES.freezeScale : 1);
    const dt = worldMs / 1000;
    this.worldMs += worldMs;
    this.score.multiplier = this.doubled ? 2 : 1;
    this.score.update(this.elapsedMs);
    this.timer?.add(-worldMs);
    if (this.checkOver(events)) return events;
    this.sweep();

    for (const t of this.targets) {
      if (t.kind === 'giant') {
        // 升到中间后停住，等玩家切。
        t.y += (GIANT_Y - t.y) * (1 - Math.exp(-dt * 5));
        t.rotation += t.spin * dt;
        continue;
      }
      t.x += t.vx * dt;
      t.y += t.vy * dt + 0.5 * RULES.gravity * dt * dt;
      t.vy += RULES.gravity * dt;
      t.rotation += t.spin * dt;
    }
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (t.kind === 'giant' || t.vy <= 0 || t.y <= GAME_HEIGHT + t.radius) continue;
      this.targets.splice(i, 1);
      // 限时的模式里漏掉水果不惩罚，也不提示。
      if (t.kind === 'bomb' || !this.lives) continue;
      this.score.breakCombo();
      this.lives.lose();
      events.push({ type: 'miss', target: t });
      if (this.checkOver(events)) return events;
    }
    if (this.giant) return events;
    for (const spec of this.spawner.update(this.worldMs)) this.spawn(spec, events);
    if (this.elapsedMs < this.stormUntil && this.elapsedMs >= this.nextStormAt) {
      this.nextStormAt = this.elapsedMs + RULES.stormIntervalMs;
      this.spawn(this.spawner.extra(), events);
    }
    return events;
  }

  get frozen(): boolean {
    return this.elapsedMs < this.freezeUntil;
  }

  get doubled(): boolean {
    return this.elapsedMs < this.doubleUntil;
  }

  private spawn(spec: SpawnSpec, events: GameEvent[]): Target {
    const target: Target = { ...spec, id: this.nextId++, rotation: 0, sliced: false };
    this.targets.push(target);
    events.push({ type: 'spawn', target });
    return target;
  }

  slash(segments: readonly SlashSegment[]): GameEvent[] {
    const events: GameEvent[] = [];
    for (const s of segments) {
      if (this.over) break;
      const angle = Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x);
      for (const t of this.targets) {
        if (t.sliced || !this.hits(s, t)) continue;
        if (t.kind === 'giant') this.hitGiant(s, t, angle, events);
        else if (t.kind === 'fruit') {
          t.sliced = true;
          const critical = this.random() < RULES.criticalChance;
          const gained = this.score.slice(t.points + (critical ? RULES.criticalBonus : 0), this.elapsedMs);
          this.credit(s, gained);
          events.push({ type: 'slice', target: t, angle, gained, combo: this.score.combo, critical });
          if (t.type in SPECIALS) this.activate(t, t.type as SpecialKey, events);
          this.countMulti(s, t, events);
          this.checkLife(events);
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
    this.sweep();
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

  /** 移走已切开的目标。遍历中不能直接删，所以先标记再统一清理。 */
  private sweep(): void {
    for (let i = this.targets.length - 1; i >= 0; i--) if (this.targets[i].sliced) this.targets.splice(i, 1);
  }

  /** 一刀多切：同一只手短时间内连续切中多个。 */
  private countMulti(s: SlashSegment, target: Target, events: GameEvent[]): void {
    const key = `${s.player}-${s.hand}`;
    const last = this.cuts.get(key);
    const count = last && this.elapsedMs - last.at <= RULES.multiWindowMs ? last.count + 1 : 1;
    this.cuts.set(key, { count, at: this.elapsedMs });
    if (count < RULES.multiFrom) return;
    const gained = this.score.bonus(RULES.multiBonus * (count - RULES.multiFrom + 1));
    this.credit(s, gained);
    events.push({ type: 'multi', target, count, gained });
  }

  private credit(s: SlashSegment, gained: number): void {
    this.playerScores[s.player] += gained;
  }

  private activate(target: Target, special: SpecialKey, events: GameEvent[]): void {
    if (special === 'golden') this.timer?.add(RULES.goldenBonusMs);
    if (special === 'freeze') this.freezeUntil = this.elapsedMs + RULES.freezeMs;
    if (special === 'storm') this.stormUntil = this.elapsedMs + RULES.stormMs;
    if (special === 'double') {
      this.doubleUntil = this.elapsedMs + RULES.doubleMs;
      this.score.multiplier = 2;
    }
    events.push({ type: 'special', target, special });
  }

  private checkLife(events: GameEvent[]): void {
    if (!this.lives || this.score.score < this.nextLifeAt) return;
    while (this.score.score >= this.nextLifeAt) this.nextLifeAt += RULES.lifeEvery;
    if (this.lives.gain()) events.push({ type: 'life' });
  }

  private startFinale(events: GameEvent[]): void {
    this.finaleEndsAt = this.elapsedMs + RULES.finaleMs;
    this.freezeUntil = 0;
    // 炸弹退场，最后几秒放心切。
    for (const t of this.targets) if (t.kind === 'bomb') t.sliced = true;
    this.giant = this.spawn(
      {
        kind: 'giant', type: GIANT.key, radius: GIANT.radius, points: GIANT.points,
        x: GAME_WIDTH / 2, y: GAME_HEIGHT + GIANT.radius, vx: 0, vy: 0, spin: 1.2,
      },
      events,
    );
    events.push({ type: 'finale' });
  }

  private hitGiant(s: SlashSegment, target: Target, angle: number, events: GameEvent[]): void {
    const key = `${s.player}-${s.hand}`;
    if (this.elapsedMs - (this.giantHitAt.get(key) ?? -Infinity) < RULES.giantHitMs) return;
    this.giantHitAt.set(key, this.elapsedMs);
    this.giantHits++;
    const gained = this.score.bonus(target.points);
    this.credit(s, gained);
    events.push({ type: 'giant', target, angle, count: this.giantHits, gained });
    if (this.giantHits >= RULES.giantMaxHits) this.finaleEndsAt = this.elapsedMs;
  }

  private hits(s: SlashSegment, t: Target): boolean {
    if (t.kind === 'bomb' && s.predicted) return false;
    if (t.kind === 'bomb') return segmentDistance(s.from, s.to, t, t) <= t.radius * BOMB_HIT_RATIO;
    const back = Math.min(s.durationMs, MAX_REWIND_MS) / 1000;
    const past = { x: t.x - t.vx * back, y: t.y - t.vy * back + 0.5 * RULES.gravity * back * back };
    return segmentDistance(s.from, s.to, past, t) <= t.radius + GESTURE.bladeWidth / 2;
  }

  private checkOver(events: GameEvent[]): boolean {
    if (this.timer?.expired && !this.giant) this.startFinale(events);
    if (!this.lives?.empty && !(this.giant && this.elapsedMs >= this.finaleEndsAt)) return false;
    this.over = true;
    events.push({ type: 'over' });
    return true;
  }
}
