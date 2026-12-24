import Phaser from 'phaser';
import type { Point } from '../../shared/types/motion';
import type { TrailPoint } from '../gesture/HandTracker';

const STEPS = 5;

/** 刀光：外圈柔光、中间彩色刃、白色刀芯三层，头宽尾尖，随时间变细变淡。 */
export class SlashTrail {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    public color: number,
    private readonly width: number,
    private readonly lifeMs: number,
  ) {
    this.g = scene.add.graphics().setDepth(52);
  }

  draw(trail: readonly TrailPoint[], now: number): void {
    this.g.clear();
    if (trail.length < 2) return;
    const points = this.smooth(trail);
    const life = Math.max(0, 1 - (now - trail[trail.length - 1].at) / this.lifeMs);
    const width = this.width * (0.45 + 0.55 * life);
    this.ribbon(points, width * 2.3, this.color, 0.16 * life);
    this.ribbon(points, width * 1.5, this.color, 0.3 * life);
    this.ribbon(points, width, this.color, 0.9 * life);
    this.ribbon(points, width * 0.5, 0xffffff, life);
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
      // 从尾到头逐渐变宽，最后一小段收成刀尖。
      const half = (width / 2) * Math.pow(t, 0.75) * Math.min(1, (1 - t) * 9 + 0.12);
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
