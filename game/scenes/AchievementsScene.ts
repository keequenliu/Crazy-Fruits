import { ACHIEVEMENTS, isDone, readProgress } from '../../shared/config/achievements';
import { BLADES, isUnlocked } from '../../shared/config/blades';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

const COLUMNS = 4;

/** 成就进度，以及用成就解锁的刀光。 */
export class AchievementsScene extends BaseScene {
  constructor() {
    super('Achievements');
  }

  create(): void {
    this.setup();
    this.enableHands();
    const { storage, settings } = this.services;
    const progress = readProgress(storage.stats);
    const done = ACHIEVEMENTS.filter((a) => isDone(a, progress)).length;
    this.title(CENTER_X, 100, '成就与刀光', 84);
    this.text(CENTER_X, 185, `已达成 ${done} / ${ACHIEVEMENTS.length}`, 36, { color: '#ffe9a8' });

    ACHIEVEMENTS.forEach((a, i) => {
      const x = CENTER_X + ((i % COLUMNS) - (COLUMNS - 1) / 2) * 430;
      const y = 300 + Math.floor(i / COLUMNS) * 175;
      const ok = isDone(a, progress);
      this.panel(x, y, 405, 155, ok ? 0.75 : 0.4);
      this.text(x, y - 42, ok ? `★ ${a.name}` : a.name, 38, { fontStyle: 'bold', color: ok ? '#ffe14d' : '#ffffff' });
      this.text(x, y + 6, a.hint, 28, { color: '#d8fbff' });
      const ratio = Math.min(1, a.value(progress) / a.goal);
      this.add.graphics()
        .fillStyle(0x000000, 0.4).fillRoundedRect(x - 170, y + 40, 340, 16, 8)
        .fillStyle(ok ? 0xffe14d : 0x4fe3ff, 1).fillRoundedRect(x - 170, y + 40, Math.max(16, 340 * ratio), 16, 8);
    });

    this.text(CENTER_X, 800, '选择刀光（单人游戏时使用）', 34, { color: '#d8fbff' });
    BLADES.forEach((blade, i) => {
      const unlocked = isUnlocked(blade, progress);
      const need = ACHIEVEMENTS.find((a) => a.key === blade.achievement);
      const button = this.button({
        x: CENTER_X + (i - (BLADES.length - 1) / 2) * 285, y: 875, width: 265, height: 84, fontSize: unlocked ? 36 : 30,
        primary: settings.blade === blade.key,
        label: unlocked ? blade.name : `${blade.name}（未解锁）`,
        onPress: () => {
          if (!unlocked) return hint.setText(`达成“${need?.name}”（${need?.hint}）后解锁`);
          this.services.update('blade', blade.key);
          return this.scene.restart();
        },
      });
      if (settings.blade === blade.key) this.focus(button, true);
    });
    const hint = this.text(CENTER_X, 945, '', 30, { color: '#ffe9a8' });
    this.button({ x: CENTER_X, y: 1015, width: 420, height: 84, label: '返回首页', onPress: () => this.scene.start('Menu') });
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }
}
