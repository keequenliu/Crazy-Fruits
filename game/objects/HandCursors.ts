import Phaser from 'phaser';
import { BLADES } from '../../shared/config/blades';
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
    this.g = scene.add.graphics().setDepth(53);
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
      c.trail.color = this.bladeColor(c.player, c.hand, now);
      const trail = tracker?.trail ?? [];
      c.trail.draw(tracker?.aim ? [...trail, tracker.aim] : trail, now);
      const manual = input.mode === 'manual' && c.player === 0 && c.hand === 'right';
      const target = manual ? input.manualCursor : (tracker?.aim ?? tracker?.position);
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

  /** 当前显示的手的位置，菜单用手操作时使用。 */
  get points(): Point[] {
    return this.cursors.flatMap((c) => (c.shown ? [c.shown] : []));
  }

  /** 手停在按钮上时的进度圈。要在 update 之后调用。 */
  drawProgress(at: Point, progress: number): void {
    const from = -Math.PI / 2;
    this.g.lineStyle(12, 0x04222c, 0.6).strokeCircle(at.x, at.y, 46);
    this.g.lineStyle(12, 0xffe14d, 1).beginPath().arc(at.x, at.y, 46, from, from + progress * Math.PI * 2).strokePath();
  }

  private bladeColor(player: number, hand: HandId, now: number): number {
    const { gesture, settings } = this.services;
    const colors = gesture.count === 1 ? BLADES.find((b) => b.key === settings.blade)?.colors : null;
    if (!colors) return HAND_COLOR[player][hand];
    if (colors !== 'rainbow') return colors[hand];
    const { color } = Phaser.Display.Color.HSVToRGB((now / 1800 + (hand === 'left' ? 0 : 0.5)) % 1, 0.75, 1) as Phaser.Display.Color;
    return color;
  }
}
