import { DIFFICULTIES, MODES } from '../../shared/config/game';
import type { GameResult, ResultGroup } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

export class ResultScene extends BaseScene {
  constructor() {
    super('Result');
  }

  create({ result, isBest }: { result: GameResult; isBest: boolean }): void {
    this.setup();
    const { storage, audio } = this.services;
    this.title(CENTER_X, 130, isBest ? '新纪录！' : result.players === 2 ? '双人成绩' : '本局成绩', 110);

    this.panel(580, 520, 860, 580);
    this.text(580, 310, '最终得分', 42, { color: '#d8fbff' });
    this.title(580, 430, String(result.score), 170);
    const seconds = Math.round(result.durationMs / 1000);
    const rows: [string, string][] = [
      ['切中水果', `${result.sliced} 个`],
      ['最高连击', `${result.maxCombo}`],
      ['切到炸弹', `${result.bombs} 个`],
      ['时长 / 难度', `${Math.floor(seconds / 60)}分${seconds % 60}秒 / ${DIFFICULTIES[result.difficulty].label}`],
    ];
    rows.forEach(([name, value], i) => {
      const y = 575 + i * 62;
      this.text(230, y, name, 38, { color: '#d8fbff' }).setOrigin(0, 0.5);
      this.text(930, y, value, 40, { fontStyle: 'bold' }).setOrigin(1, 0.5);
    });

    this.panel(1400, 520, 640, 580);
    this.text(1400, 285, `${MODES[result.mode].label} · ${result.players === 2 ? '双人' : '单人'}`, 42, { color: '#d8fbff' });
    storage.topResults(6, result).forEach((r, i) => {
      const y = 370 + i * 70;
      const mine = !r.device && r.playedAt === result.playedAt;
      const color = mine ? '#ffe14d' : '#ffffff';
      this.text(1130, y, `${i + 1}`, 42, { color, fontStyle: 'bold' }).setOrigin(0, 0.5);
      this.text(1220, y, `${r.score}`, 46, { color, fontStyle: 'bold' }).setOrigin(0, 0.5);
      this.text(1670, y, mine ? '本局' : (r.device ?? formatDate(r.playedAt)), 34, { color }).setOrigin(1, 0.5);
    });

    this.button({
      x: CENTER_X - 230, y: 930, width: 420, height: 110, fontSize: 46, primary: true,
      label: '再来一局', onPress: () => this.replay(result),
    });
    this.button({
      x: CENTER_X + 230, y: 930, width: 420, height: 110, fontSize: 46,
      label: '返回首页', onPress: () => this.scene.start('Menu'),
    });
    if (isBest) audio.fanfare();
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }

  /** 玩家还在摄像头前就直接开局，否则重新校准。 */
  private replay({ mode, players }: ResultGroup): void {
    const ready = this.services.input.playersReady(performance.now(), 1000, players);
    if (ready) this.scene.start('Game', { mode });
    else this.scene.start('Calibration', { mode, players });
  }
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${two(d.getHours())}:${two(d.getMinutes())}`;
}
