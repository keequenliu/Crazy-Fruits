import { MODES } from '../../shared/config/game';
import type { GameMode, PlayerCount } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

const ORDER: readonly GameMode[] = ['classic', 'timed', 'frenzy'];
const ICON: Record<GameMode, string> = { classic: 'watermelon', timed: 'golden', frenzy: 'blueberry' };

export class ModeScene extends BaseScene {
  constructor() {
    super('Mode');
  }

  create({ players }: { players: PlayerCount }): void {
    this.setup();
    this.enableHands();
    const { storage } = this.services;
    this.title(CENTER_X, 140, players === 2 ? '双人游戏 · 选择模式' : '单人游戏 · 选择模式', 90);
    ORDER.forEach((mode, i) => {
      const x = CENTER_X + (i - 1) * 540;
      const spec = MODES[mode];
      this.panel(x, 520, 490, 560);
      const icon = this.image(x, 365, ICON[mode]).setDisplaySize(290, 290);
      this.tweens.add({ targets: icon, angle: 14, y: 352, duration: 1400 + i * 150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.text(x, 535, spec.summary, 33, { color: '#fff1d6', align: 'center', lineSpacing: 10 });
      const best = storage.stats({ mode, players }).bestScore;
      this.text(x, 640, best > 0 ? `最高分 ${best}` : '还没有成绩', 34, { color: '#ffe9a8' });
      this.button({
        x, y: 730, width: 400, height: 100, fontSize: 46, primary: true, label: spec.label, fruit: { key: ICON[mode], sprite: icon },
        onPress: () => this.play({ mode, players }),
      });
    });
    this.button({ x: CENTER_X, y: 930, width: 420, label: '返回首页', onPress: () => this.scene.start('Menu') });
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }
}
