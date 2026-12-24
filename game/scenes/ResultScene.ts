import Phaser from 'phaser';
import { DIFFICULTIES, MODES } from '../../shared/config/game';
import type { GameResult } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

export interface ResultData {
  result: GameResult;
  isBest: boolean;
  /** 每名玩家切出的分数。 */
  playerScores: readonly number[];
  /** 这一局新达成的成就名。 */
  unlocked: readonly string[];
}

export class ResultScene extends BaseScene {
  constructor() {
    super('Result');
  }

  create({ result, isBest, playerScores, unlocked }: ResultData): void {
    this.setup();
    this.enableHands();
    const { storage, audio } = this.services;
    this.title(CENTER_X, 130, isBest ? '新纪录！' : result.players === 2 ? '双人成绩' : '本局成绩', 110);

    if (result.players === 2) {
      const [a, b] = playerScores;
      const verdict = a === b ? '平分秋色' : a > b ? '左边玩家领先' : '右边玩家领先';
      this.text(CENTER_X, 842, `左边 ${a} 分　右边 ${b} 分　${verdict}`, 36, { color: '#ffe9a8' });
    }
    if (unlocked.length > 0) {
      this.text(CENTER_X, 1030, `★ 达成成就：${unlocked.join('、')}`, 38, { color: '#ffe14d', fontStyle: 'bold' });
    }
    this.panel(580, 520, 860, 580);
    this.text(580, 310, '最终得分', 42, { color: '#fff1d6' });
    this.countUp(this.title(580, 430, '0', 170), result.score, isBest);
    const seconds = Math.round(result.durationMs / 1000);
    const rows: [string, string][] = [
      ['切中水果', `${result.sliced} 个`],
      ['最高连击', `${result.maxCombo}`],
      ['切到炸弹', `${result.bombs} 个`],
      ['时长 / 难度', `${Math.floor(seconds / 60)}分${seconds % 60}秒 / ${DIFFICULTIES[result.difficulty].label}`],
    ];
    rows.forEach(([name, value], i) => {
      const y = 575 + i * 62;
      this.text(230, y, name, 38, { color: '#fff1d6' }).setOrigin(0, 0.5);
      this.text(930, y, value, 40, { fontStyle: 'bold' }).setOrigin(1, 0.5);
    });

    this.panel(1400, 520, 640, 580);
    this.text(1400, 285, `${MODES[result.mode].label} · ${result.players === 2 ? '双人' : '单人'}`, 42, { color: '#fff1d6' });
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
      icon: 'watermelon', label: '再来一局', onPress: () => this.play(result),
    });
    this.button({
      x: CENTER_X + 230, y: 930, width: 420, height: 110, fontSize: 46,
      label: '返回首页', onPress: () => this.scene.start('Menu'),
    });
    if (isBest || unlocked.length > 0) audio.fanfare();
  }

  /** 分数从 0 滚到最终值；新纪录再放一轮果汁礼花。 */
  private countUp(label: Phaser.GameObjects.Text, score: number, celebrate: boolean): void {
    const shown = { value: 0 };
    this.tweens.add({
      targets: shown, value: score, duration: Math.min(1400, 300 + score * 4), delay: 250, ease: 'Cubic.easeOut',
      onUpdate: () => label.setText(String(Math.round(shown.value))),
      onComplete: () => {
        label.setText(String(score));
        this.tweens.add({ targets: label, scale: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
        if (score > 0) this.effects.burst(580, 430, 0xffc24a, 30);
      },
    });
    if (!celebrate) return;
    const colors = [0xff3b4a, 0xffd93b, 0x9bdc3c, 0x6a5cff, 0xff9a1f];
    this.time.addEvent({
      delay: 260, repeat: 11,
      callback: () => this.effects.spray(Phaser.Math.Between(200, 1720), Phaser.Math.Between(120, 420), Phaser.Utils.Array.GetRandom(colors), 26),
    });
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${two(d.getHours())}:${two(d.getMinutes())}`;
}
