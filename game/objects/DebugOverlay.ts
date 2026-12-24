import type Phaser from 'phaser';
import type { MotionFrame, Point } from '../../shared/types/motion';
import type { Services } from '../services';
import { HAND_COLOR } from './HandCursors';

const W = 400;
const H = 225;
const X = 1490;
const Y = 700;

/** 开发调试用：显示关键点连线、识别帧率和画面帧率。只画骨骼，不显示摄像头画面。 */
export class DebugOverlay {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly services: Services,
    private readonly label: Phaser.GameObjects.Text,
  ) {
    this.g = scene.add.graphics().setDepth(90);
    label.setOrigin(0, 0).setPosition(X, Y + H + 6).setDepth(90);
  }

  update(now: number): void {
    const { gesture, input } = this.services;
    this.g.clear().fillStyle(0x000000, 0.5).fillRect(X, Y, W, H);
    this.label.setText(
      `识别 ${input.poseFps(now)} FPS  画面 ${Math.round(this.scene.game.loop.actualFps)} FPS\n摄像头：${input.status.state}`,
    );
    if (input.mode === 'motion') gesture.players.forEach((p, i) => this.drawArms(p.lastFrame, i));
  }

  private drawArms(f: MotionFrame | null, player: number): void {
    if (!f?.body) return;
    const { mirror } = this.services.settings;
    const at = (p: Point): Point => ({ x: X + (mirror ? 1 - p.x : p.x) * W, y: Y + p.y * H });
    const lw = { x: f.left_wrist_x, y: f.left_wrist_y };
    const rw = { x: f.right_wrist_x, y: f.right_wrist_y };
    const { left_shoulder: ls, right_shoulder: rs, left_elbow: le, right_elbow: re } = f.body;
    const line = (color: number, ...points: Point[]) => {
      this.g.lineStyle(5, color, 1);
      for (let i = 1; i < points.length; i++) {
        const a = at(points[i - 1]);
        const b = at(points[i]);
        this.g.lineBetween(a.x, a.y, b.x, b.y);
      }
    };
    line(0xffffff, ls, rs);
    line(HAND_COLOR[player].left, ls, le, lw);
    line(HAND_COLOR[player].right, rs, re, rw);
  }
}
