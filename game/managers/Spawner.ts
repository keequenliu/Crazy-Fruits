import { BOMB_RADIUS, FRUITS, GAME_HEIGHT, GAME_WIDTH, RULES, SPECIALS, type DifficultySpec, type FruitSpec, type ModeSpec } from '../../shared/config/game';

export interface SpawnSpec {
  kind: 'fruit' | 'bomb' | 'giant';
  /** 水果种类；炸弹为 'bomb'。 */
  type: string;
  radius: number;
  points: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
}

const MARGIN = 260;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 决定什么时候抛、抛什么、往哪抛。 */
export class Spawner {
  private nextWaveAt: number = RULES.firstWaveMs;

  constructor(
    private readonly spec: DifficultySpec,
    private readonly mode: ModeSpec,
    private readonly random: () => number = Math.random,
  ) {}

  update(elapsedMs: number): SpawnSpec[] {
    if (elapsedMs < this.nextWaveAt) return [];
    const ramp = Math.min(1, elapsedMs / this.spec.rampMs);
    this.nextWaveAt = elapsedMs + lerp(...this.spec.waveIntervalMs, ramp) * this.mode.intervalScale * lerp(0.85, 1.15, this.random());

    const max = Math.round(lerp(...this.spec.maxPerWave, ramp));
    const fruits = 1 + this.mode.extraPerWave + Math.floor(this.random() * max);
    const withBomb = this.random() < lerp(...this.spec.bombChance, ramp) * this.mode.bombScale;
    return this.wave(fruits, withBomb);
  }

  /** 同一波的目标各占一条竖向通道，起抛时不会叠在一起。 */
  private wave(fruits: number, withBomb: boolean): SpawnSpec[] {
    const total = fruits + (withBomb ? 1 : 0);
    const { specials, specialChance } = this.mode;
    const special = this.random() < specialChance ? specials[Math.floor(this.random() * specials.length)] : null;
    // 数到第几个水果时换成特殊水果。
    let untilSpecial = special ? Math.floor(this.random() * fruits) : -1;
    const bombLane = withBomb ? Math.floor(this.random() * total) : -1;
    const lane = (GAME_WIDTH - MARGIN * 2) / total;
    return Array.from({ length: total }, (_, i) => {
      const x = MARGIN + lane * (i + lerp(0.25, 0.75, this.random()));
      if (i === bombLane) {
        return this.launch({ kind: 'bomb', type: 'bomb', radius: BOMB_RADIUS, points: 0 }, x);
      }
      return this.fruit(x, special && untilSpecial-- === 0 ? SPECIALS[special] : this.anyFruit());
    });
  }

  /** 水果雨中的一个水果，不带炸弹。 */
  extra(): SpawnSpec {
    return this.fruit(lerp(MARGIN, GAME_WIDTH - MARGIN, this.random()), this.anyFruit());
  }

  private anyFruit(): FruitSpec {
    return FRUITS[Math.floor(this.random() * FRUITS.length)];
  }

  private fruit(x: number, f: FruitSpec): SpawnSpec {
    return this.launch({ kind: 'fruit', type: f.key, radius: f.radius, points: f.points }, x);
  }

  private launch(base: Pick<SpawnSpec, 'kind' | 'type' | 'radius' | 'points'>, x: number): SpawnSpec {
    const y = GAME_HEIGHT + base.radius;
    const apex = lerp(200, 460, this.random());
    const vy = -Math.sqrt(2 * RULES.gravity * (y - apex));
    const airTime = (2 * -vy) / RULES.gravity;
    // 落点偏向屏幕中央，保证全程在画面内。
    const landing = lerp(x, GAME_WIDTH / 2 + (this.random() - 0.5) * 900, lerp(0.2, 0.7, this.random()));
    return { ...base, x, y, vx: (landing - x) / airTime, vy, spin: lerp(-2.5, 2.5, this.random()) };
  }
}
