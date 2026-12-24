import { DIFFICULTIES, MODES } from '../../shared/config/game';
import type { GameMode, ResultGroup } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';
import { formatDate } from './ResultScene';

const COLUMNS = [250, 420, 600, 780, 980, 1280, 1600];

export class HistoryScene extends BaseScene {
  constructor() {
    super('History');
  }

  create(group: ResultGroup): void {
    this.setup();
    this.enableHands();
    const { mode, players } = group;
    const { storage } = this.services;
    const stats = storage.stats(group);
    this.title(CENTER_X, 115, `${MODES[mode].label} · ${players === 2 ? '双人' : '单人'}成绩`, 90);
    this.text(
      CENTER_X, 215,
      `共 ${stats.games} 局　最高分 ${stats.bestScore}　累计切中 ${stats.totalSliced} 个　最高连击 ${stats.bestCombo}`,
      38, { color: '#ffe9a8' },
    );
    this.panel(CENTER_X, 570, 1560, 600);
    const results = storage.topResults(8, group);
    if (results.length === 0) {
      this.text(CENTER_X, 570, '还没有成绩，先去玩一局吧', 48);
    } else {
      this.row(315, ['名次', '得分', '切中', '连击', '难度', '时间', '来自'], '#fff1d6', 34);
      results.forEach((r, i) =>
        this.row(
          380 + i * 62,
          [`${i + 1}`, `${r.score}`, `${r.sliced}`, `${r.maxCombo}`, DIFFICULTIES[r.difficulty].label, formatDate(r.playedAt), r.device ?? '本机'],
          i === 0 ? '#ffe14d' : '#ffffff',
          40,
        ),
      );
    }
    const modes = Object.keys(MODES) as GameMode[];
    const nextMode = modes[(modes.indexOf(mode) + 1) % modes.length];
    const items: [string, () => void][] = [
      [`看${MODES[nextMode].label}`, () => this.scene.restart({ mode: nextMode, players })],
      [players === 2 ? '看单人成绩' : '看双人成绩', () => this.scene.restart({ mode, players: players === 2 ? 1 : 2 })],
      ['返回首页', () => this.scene.start('Menu')],
    ];
    items.forEach(([label, onPress], i) => this.button({ x: CENTER_X + (i - 1) * 450, y: 975, width: 410, label, onPress }));
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }

  private row(y: number, cells: string[], color: string, size: number): void {
    cells.forEach((c, i) => this.text(COLUMNS[i], y, c, size, { color, fontStyle: 'bold' }));
  }
}
