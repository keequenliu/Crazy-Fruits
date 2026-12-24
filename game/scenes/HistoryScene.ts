import { DIFFICULTIES } from '../../shared/config/game';
import type { PlayerCount } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';
import { formatDate } from './ResultScene';

const COLUMNS = [300, 480, 760, 1000, 1220, 1560];

export class HistoryScene extends BaseScene {
  constructor() {
    super('History');
  }

  create(data: { players?: PlayerCount }): void {
    this.setup();
    const players = data.players ?? 1;
    const { storage } = this.services;
    const stats = storage.stats(players);
    this.title(CENTER_X, 115, players === 2 ? '双人历史成绩' : '单人历史成绩', 90);
    this.text(
      CENTER_X, 215,
      `共 ${stats.games} 局　最高分 ${stats.bestScore}　累计切中 ${stats.totalSliced} 个　最高连击 ${stats.bestCombo}`,
      38, { color: '#ffe9a8' },
    );
    this.panel(CENTER_X, 570, 1560, 600);
    const results = storage.topResults(8, players);
    if (results.length === 0) {
      this.text(CENTER_X, 570, '还没有成绩，先去玩一局吧', 48);
    } else {
      this.row(315, ['名次', '得分', '切中', '连击', '难度', '时间'], '#d8fbff', 34);
      results.forEach((r, i) =>
        this.row(
          380 + i * 62,
          [`${i + 1}`, `${r.score}`, `${r.sliced}`, `${r.maxCombo}`, DIFFICULTIES[r.difficulty].label, formatDate(r.playedAt)],
          i === 0 ? '#ffe14d' : '#ffffff',
          40,
        ),
      );
    }
    this.button({
      x: CENTER_X - 230, y: 975, width: 420, label: players === 2 ? '看单人成绩' : '看双人成绩',
      onPress: () => this.scene.restart({ players: players === 2 ? 1 : 2 }),
    });
    this.button({ x: CENTER_X + 230, y: 975, width: 420, label: '返回首页', onPress: () => this.scene.start('Menu') });
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }

  private row(y: number, cells: string[], color: string, size: number): void {
    cells.forEach((c, i) => this.text(COLUMNS[i], y, c, size, { color, fontStyle: 'bold' }));
  }
}
