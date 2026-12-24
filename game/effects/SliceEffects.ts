import Phaser from 'phaser';
import { ALL_FRUITS } from '../../shared/config/game';
import { SPLAT_COUNT } from '../assets/textures';

const JUICE = new Map(ALL_FRUITS.map((f) => [f.key, f.juice]));
export const juiceOf = (key: string) => JUICE.get(key) ?? 0xffffff;

/** 墙上同时留存的汁渍上限，水果雨时控制透明叠加的开销。 */
const MAX_SPLATS = 14;
const HALF_LIFE_MS = 1500;
const GRAVITY = 1700;

export interface SliceTarget {
  key: string;
  x: number;
  y: number;
  radius: number;
  vx?: number;
  vy?: number;
}

/** 切开水果、炸弹爆炸等画面效果，对局和菜单共用。 */
export class SliceEffects {
  private readonly drops: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly mist: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private splats: Phaser.GameObjects.Image[] = [];
  private readonly unit: number;

  constructor(private readonly scene: Phaser.Scene, renderScale: number) {
    this.unit = 1 / renderScale;
    const u = this.unit;
    this.drops = scene.add
      .particles(0, 0, 'drop', {
        speed: { min: 160, max: 900 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.15 * u, end: 0.15 * u },
        lifespan: { min: 380, max: 950 },
        gravityY: 1500,
        emitting: false,
      })
      .setDepth(20);
    this.mist = scene.add
      .particles(0, 0, 'glow', {
        speed: { min: 20, max: 170 },
        scale: { start: 0.5 * u, end: 1.1 * u },
        alpha: { start: 0.34, end: 0 },
        lifespan: { min: 260, max: 480 },
        emitting: false,
      })
      .setDepth(13);
    this.sparks = scene.add
      .particles(0, 0, 'glow', {
        speed: { min: 200, max: 1100 },
        scale: { start: 0.3 * u, end: 0 },
        lifespan: { min: 300, max: 900 },
        gravityY: 700,
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      })
      .setDepth(22);
  }

  slice(t: SliceTarget, angle: number, big = false): void {
    const juice = juiceOf(t.key);
    this.splat(t.x, t.y, t.radius, juice);
    this.spray(t.x, t.y, juice, big ? 44 : 20);
    this.mist.setParticleTint(juice);
    this.mist.explode(3, t.x, t.y);
    this.cut(t.x, t.y, angle, t.radius);
    this.halves(t, angle);
  }

  spray(x: number, y: number, tint: number, count: number): void {
    this.drops.setParticleTint(tint);
    this.drops.explode(count, x, y);
  }

  burst(x: number, y: number, tint: number, count = 26): void {
    this.sparks.setParticleTint(tint);
    this.sparks.explode(count, x, y);
    this.ring(x, y, tint, 1.6);
  }

  explode(x: number, y: number): void {
    const { scene, unit } = this;
    const rays = scene.add.image(x, y, 'rays').setScale(unit * 0.6).setDepth(23).setTint(0xfff1b8).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({
      targets: rays, scale: unit * 5.5, angle: 40, alpha: 0, duration: 620, ease: 'Cubic.easeOut', onComplete: () => rays.destroy(),
    });
    const ball = scene.add.image(x, y, 'glow').setScale(unit).setDepth(22).setTint(0xff7a1f);
    scene.tweens.add({ targets: ball, scale: unit * 4.2, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => ball.destroy() });
    this.ring(x, y, 0xffd9a0, 4);
    this.sparks.setParticleTint(0xffa23a);
    this.sparks.explode(46, x, y);
    scene.cameras.main.shake(380, 0.016);
    scene.cameras.main.flash(240, 255, 240, 215);
  }

  /** 切口处一闪而过的亮光。 */
  cut(x: number, y: number, angle: number, radius: number): void {
    const s = (this.unit * radius * 4.6) / 512;
    const line = this.scene.add.image(x, y, 'cut').setRotation(angle).setDepth(24).setBlendMode(Phaser.BlendModes.ADD).setScale(s * 0.5, s * 2.2);
    this.scene.tweens.add({
      targets: line, scaleX: s * 1.25, scaleY: 0, duration: 190, ease: 'Quad.easeOut', onComplete: () => line.destroy(),
    });
  }

  private ring(x: number, y: number, tint: number, size: number): void {
    const ring = this.scene.add.image(x, y, 'ring').setTint(tint).setScale(this.unit * 0.3).setDepth(21).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ring, scale: this.unit * size, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: () => ring.destroy(),
    });
  }

  private splat(x: number, y: number, radius: number, tint: number): void {
    if (this.splats.length >= MAX_SPLATS) this.removeSplat(this.splats[0]);
    const s = (this.unit * radius) / 74;
    const splat = this.scene.add
      .image(x, y, `splat-${Phaser.Math.Between(0, SPLAT_COUNT - 1)}`)
      .setTint(tint)
      .setAngle(Phaser.Math.Between(0, 359))
      .setDepth(1)
      .setAlpha(0.88)
      .setScale(s * 0.45);
    this.splats.push(splat);
    this.scene.tweens.add({ targets: splat, scale: s, duration: 130, ease: 'Back.easeOut' });
    // 先停留，再边往下淌边淡去。
    this.scene.tweens.add({
      targets: splat, alpha: 0, y: y + 46, delay: 900, duration: 1500, ease: 'Sine.easeIn', onComplete: () => this.removeSplat(splat),
    });
  }

  private removeSplat(splat: Phaser.GameObjects.Image): void {
    this.splats = this.splats.filter((s) => s !== splat);
    this.scene.tweens.killTweensOf(splat);
    splat.destroy();
  }

  /** 两半沿切线的垂直方向弹开，翻滚着落下。 */
  private halves(t: SliceTarget, angle: number): void {
    // 切面朝上的半边始终在下方，方向和刀路一致。
    const a = Math.cos(angle) < 0 ? angle + Math.PI : angle;
    for (const side of [-1, 1]) {
      const half = this.scene.add.image(t.x, t.y, `${t.key}-${side < 0 ? 'top' : 'bottom'}`).setRotation(a).setDepth(12);
      half.setScale((t.radius * 2.6) / half.width);
      const base = half.scale;
      const nx = -Math.sin(a) * side;
      const ny = Math.cos(a) * side;
      const push = 250 + Math.random() * 90;
      const vx = (t.vx ?? 0) * 0.5 + nx * push + side * 60;
      const vy = Math.min((t.vy ?? 0) * 0.4, 0) + ny * push * 0.7 - 210;
      const spin = side * (1.5 + Math.random() * 1.8);
      const pos = { s: 0 };
      const life = HALF_LIFE_MS / 1000;
      this.scene.tweens.add({
        targets: pos, s: life, duration: HALF_LIFE_MS,
        onUpdate: () => {
          const { s } = pos;
          half
            .setPosition(t.x + vx * s, t.y + vy * s + 0.5 * GRAVITY * s * s)
            .setRotation(a + spin * s)
            .setScale(base * (1 + 0.12 * s));
        },
        onComplete: () => half.destroy(),
      });
    }
  }
}
