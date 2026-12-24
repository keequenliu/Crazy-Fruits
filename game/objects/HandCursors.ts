import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import { GESTURE } from '../../shared/config/gesture';
import { HANDS, type HandId, type Point } from '../../shared/types/motion';
import { SlashTrail } from '../effects/SlashTrail';
import type { Services } from '../services';

/** 按玩家、左右手区分颜色。 */
export const HAND_COLOR: readonly Record<HandId, number>[] = [
  { left: 0x4fe3ff, right: 0xffb02e },
  { left: 0xff7ad9, right: 0xa6ff5c },
];
/** 识别约 10–30 FPS，画面 60 FPS；光标按这个时间常数追上去，看起来才连续。 */
const FOLLOW_MS = 35;

interface Cursor {
  player: number;
  hand: HandId;
  trail: SlashTrail;
  shown: Point | null;
}

/** 每只手的光标和刀光，校准和游戏共用。 */
export class HandCursors {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly cursors: Cursor[];

  constructor(
    scene: Phaser.Scene,
    private readonly services: Services,
  ) {
    this.g = scene.add.graphics().setDepth(41);
    this.cursors = HAND_COLOR.flatMap((colors, player) =>
      HANDS.map((hand) => ({
        player,
        hand,
        trail: new SlashTrail(scene, colors[hand], GESTURE.bladeWidth, GESTURE.trailMs),
        shown: null,
      })),
    );
  }

  update(now: number, deltaMs: number): void {
    const { gesture, input } = this.services;
    this.g.clear();
    for (const c of this.cursors) {
      const tracker = gesture.players[c.player]?.hands[c.hand];
      c.trail.draw(tracker?.trail ?? [], now);
      const manual = input.mode === 'manual' && c.player === 0 && c.hand === 'right';
      const target = manual ? input.manualCursor : tracker?.position;
      if (!target) {
        c.shown = null;
        continue;
      }
      const s = (c.shown ??= { ...target });
      const k = manual ? 1 : 1 - Math.exp(-deltaMs / FOLLOW_MS);
      s.x += (target.x - s.x) * k;
      s.y += (target.y - s.y) * k;
      // 手伸出画布时光标停在边缘，玩家知道手还在被跟踪。
      const x = Math.max(24, Math.min(GAME_WIDTH - 24, s.x));
      const y = Math.max(24, Math.min(GAME_HEIGHT - 24, s.y));
      const color = HAND_COLOR[c.player][c.hand];
      this.g.fillStyle(color, 0.35).fillCircle(x, y, 30);
      this.g.fillStyle(0xffffff, 1).fillCircle(x, y, 13);
      this.g.lineStyle(5, color, 1).strokeCircle(x, y, 22);
    }
  }
}
