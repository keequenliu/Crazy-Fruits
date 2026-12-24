import Phaser from 'phaser';
import type { Point } from '../../shared/types/motion';
import type { TrailPoint } from '../gesture/HandTracker';

const STEPS = 5;

/** 刀光：把轨迹点平滑后画成头粗尾细的光带，随时间变淡。 */
export class SlashTrail {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly color: number,
    private readonly width: number,
    private readonly lifeMs: number,
  ) {
    this.g = scene.add.graphics().setDepth(40);
  }

  draw(trail: readonly TrailPoint[], now: number): void {
    this.g.clear();
    if (trail.length < 2) return;
    const points = this.smooth(trail);
    const alpha = Math.max(0, 1 - (now - trail[trail.length - 1].at) / this.lifeMs);
    this.ribbon(points, this.width, this.color, 0.75 * alpha);
    this.ribbon(points, this.width * 0.42, 0xffffff, 0.95 * alpha);
  }

  private smooth(trail: readonly TrailPoint[]): Point[] {
    const xs = trail.map((p) => p.x);
    const ys = trail.map((p) => p.y);
    const n = (trail.length - 1) * STEPS;
    return Array.from({ length: n + 1 }, (_, i) => ({
      x: Phaser.Math.Interpolation.CatmullRom(xs, i / n),
      y: Phaser.Math.Interpolation.CatmullRom(ys, i / n),
    }));
  }

  private ribbon(points: Point[], width: number, color: number, alpha: number): void {
    const left: Point[] = [];
    const right: Point[] = [];
    const last = points.length - 1;
    for (let i = 0; i <= last; i++) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(last, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const t = i / last;
      // 尾部收尖，头部最后一小段也收圆。
      const half = (width / 2) * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62);
      const nx = (-(b.y - a.y) / len) * half;
      const ny = ((b.x - a.x) / len) * half;
      left.push({ x: points[i].x + nx, y: points[i].y + ny });
      right.push({ x: points[i].x - nx, y: points[i].y - ny });
    }
    this.g.fillStyle(color, alpha);
    for (let i = 0; i < last; i++) {
      this.g.fillTriangle(left[i].x, left[i].y, right[i].x, right[i].y, left[i + 1].x, left[i + 1].y);
      this.g.fillTriangle(right[i].x, right[i].y, right[i + 1].x, right[i + 1].y, left[i + 1].x, left[i + 1].y);
    }
  }
}
