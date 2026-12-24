import type Phaser from 'phaser';
import type { Point } from '../../shared/types/motion';
import type { Services } from '../services';

/** 在水果后面画出玩家上半身的影子，看得到自己站在哪、手伸到哪。只用关键点，不显示摄像头画面。 */
export class PlayerShadow {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly services: Services,
  ) {
    this.g = scene.add.graphics().setDepth(1).setAlpha(0.22);
  }

  update(now: number): void {
    this.g.clear();
    const { gesture, input } = this.services;
    if (input.mode !== 'motion') return;
    for (const player of gesture.players) {
      const f = player.lastFrame;
      if (!f?.body || !player.playerVisible(now, 400)) continue;
      const at = (p: Point) => player.mapper.map(p.x, p.y, f.aspect);
      const ls = at(f.body.left_shoulder);
      const rs = at(f.body.right_shoulder);
      const le = at(f.body.left_elbow);
      const re = at(f.body.right_elbow);
      if (!ls || !rs || !le || !re) continue;
      const w = Math.hypot(ls.x - rs.x, ls.y - rs.y);
      const mid = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
      this.g.fillStyle(0x001018, 1);
      this.g.fillEllipse(mid.x, mid.y - w * 0.62, w * 0.5, w * 0.64);
      this.g.fillRoundedRect(mid.x - w * 0.56, mid.y - w * 0.14, w * 1.12, w * 2.2, w * 0.2);
      // 手的位置用平滑后的坐标，和光标对齐。
      this.arm(ls, le, player.hands.left.position, w);
      this.arm(rs, re, player.hands.right.position, w);
    }
  }

  private arm(shoulder: Point, elbow: Point, hand: Point | null, w: number): void {
    const points = hand ? [shoulder, elbow, hand] : [shoulder, elbow];
    this.g.lineStyle(w * 0.24, 0x001018, 1);
    points.forEach((p, i) => {
      this.g.fillCircle(p.x, p.y, w * (i === 2 ? 0.16 : 0.12));
      if (i > 0) this.g.lineBetween(points[i - 1].x, points[i - 1].y, p.x, p.y);
    });
  }
}
