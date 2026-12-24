import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import { GESTURE } from '../../shared/config/gesture';
import { HANDS, type HandId, type Point } from '../../shared/types/motion';
import { SlashTrail } from '../effects/SlashTrail';
import type { Services } from '../services';

export const HAND_COLOR: Record<HandId, number> = { left: 0x4fe3ff, right: 0xffb02e };
/** 识别约 10–30 FPS，画面 60 FPS；光标按这个时间常数追上去，看起来才连续。 */
const FOLLOW_MS = 35;

/** 双手光标和刀光，校准和游戏共用。 */
export class HandCursors {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly trails: Record<HandId, SlashTrail>;
  private readonly shown: Record<HandId, Point | null> = { left: null, right: null };

  constructor(
    scene: Phaser.Scene,
    private readonly services: Services,
  ) {
    this.g = scene.add.graphics().setDepth(41);
    const trail = (h: HandId) => new SlashTrail(scene, HAND_COLOR[h], GESTURE.bladeWidth, GESTURE.trailMs);
    this.trails = { left: trail('left'), right: trail('right') };
  }

  update(now: number, deltaMs: number): void {
    const { gesture, input } = this.services;
    this.g.clear();
    for (const hand of HANDS) {
      const tracker = gesture.hands[hand];
      this.trails[hand].draw(tracker.trail, now);
      const manual = input.mode === 'manual' && hand === 'right';
      const target = manual ? input.manualCursor : tracker.position;
      if (!target) {
        this.shown[hand] = null;
        continue;
      }
      const s = (this.shown[hand] ??= { ...target });
      const k = manual ? 1 : 1 - Math.exp(-deltaMs / FOLLOW_MS);
      s.x += (target.x - s.x) * k;
      s.y += (target.y - s.y) * k;
      // 手伸出画布时光标停在边缘，玩家知道手还在被跟踪。
      const x = Math.max(24, Math.min(GAME_WIDTH - 24, s.x));
      const y = Math.max(24, Math.min(GAME_HEIGHT - 24, s.y));
      this.g.fillStyle(HAND_COLOR[hand], 0.35).fillCircle(x, y, 30);
      this.g.fillStyle(0xffffff, 1).fillCircle(x, y, 13);
      this.g.lineStyle(5, HAND_COLOR[hand], 1).strokeCircle(x, y, 22);
    }
  }
}
