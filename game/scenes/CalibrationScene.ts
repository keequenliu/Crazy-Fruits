import type { GameMode, PlayerCount } from '../../shared/types/game';
import { HANDS, type HandId } from '../../shared/types/motion';
import { CalibrationFlow, type CalibrationStep } from '../gesture/CalibrationFlow';
import { DebugOverlay } from '../objects/DebugOverlay';
import { HandCursors } from '../objects/HandCursors';
import { CAMERA_TEXT, isCameraFailure } from '../platform/cameraText';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

export interface CalibrationData {
  /** 校准后进入的模式；null 表示只校准，完成后回首页。 */
  mode: GameMode | null;
  players: PlayerCount;
}

const STEPS: CalibrationStep[] = ['find_player', 'raise_hands', 'swing', 'done'];
const STEP_TEXT: Record<CalibrationStep, [string, string]> = {
  find_player: ['未检测到玩家', '请站在摄像头前方约 2 米处，露出上半身'],
  raise_hands: ['请抬起双手', '把双手举过肩膀，停一下'],
  swing: ['挥一挥双手', '左右手各快速挥动一次'],
  done: ['双手识别成功', '可以开始游戏'],
};
const HAND_NAME: Record<HandId, string> = { left: '左手', right: '右手' };
const DONE_HOLD_MS = 1300;

interface PlayerPanel {
  flow: CalibrationFlow;
  epoch: number;
  labels: Record<HandId, Phaser.GameObjects.Text>;
}

/** 每名玩家各走一遍校准流程，全部完成后进入游戏。 */
export class CalibrationScene extends BaseScene {
  private mode: GameMode | null = null;
  private playerCount: PlayerCount = 1;
  private panels: PlayerPanel[] = [];
  private cursors!: HandCursors;
  private debug: DebugOverlay | null = null;
  private heading!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private failed = false;
  private doneAt: number | null = null;

  constructor() {
    super('Calibration');
  }

  create(data: CalibrationData): void {
    this.setup();
    this.mode = data.mode;
    this.playerCount = data.players;
    this.failed = false;
    this.doneAt = null;
    const { input, gesture, settings } = this.services;
    input.startMotion(data.players);

    this.title(CENTER_X, 120, data.players === 2 ? '双人体感校准' : '体感校准', 84);
    this.panel(CENTER_X, 480, 1240, 440);
    this.heading = this.text(CENTER_X, 350, '', 76, { fontStyle: 'bold' });
    this.hint = this.text(CENTER_X, 410, '', 42, {
      color: '#fff1d6', align: 'center', wordWrap: { width: 1140, useAdvancedWrap: true },
    }).setOrigin(0.5, 0);
    this.panels = gesture.players.map((_, player) => {
      const y = data.players === 1 ? 610 : 570 + player * 75;
      const label = (dx: number) => this.text(CENTER_X + dx, y, '', data.players === 1 ? 46 : 38, { fontStyle: 'bold' });
      return { flow: new CalibrationFlow(), epoch: gesture.epoch(player), labels: { left: label(-280), right: label(280) } };
    });
    this.cursors = new HandCursors(this, this.services);
    this.debug = settings.debug ? new DebugOverlay(this, this.services, this.text(0, 0, '', 26)) : null;
    this.showButtons(false);
  }

  override update(_time: number, delta: number): void {
    const now = performance.now();
    const { gesture, input, audio } = this.services;
    gesture.tick(now);
    gesture.players.forEach((player, i) => {
      const panel = this.panels[i];
      if (panel.epoch !== gesture.epoch(i)) {
        panel.epoch = gesture.epoch(i);
        panel.flow = new CalibrationFlow();
      }
      for (const { frame, at } of player.takeFrames()) panel.flow.onFrame(frame, at);
      panel.flow.tick(now);
      for (const s of player.takeSlashes()) panel.flow.onSwing(s.hand);
    });
    const done = this.panels.every((p) => p.flow.step === 'done');
    if (!done) this.doneAt = null;
    else if (this.doneAt === null) {
      this.doneAt = now;
      audio.fanfare();
    }
    this.cursors.update(now, delta);
    this.debug?.update(now);

    const failed = isCameraFailure(input.status.state);
    if (failed !== this.failed) {
      this.failed = failed;
      this.showButtons(failed);
    }
    this.refresh();
    if (this.doneAt !== null && now - this.doneAt >= DONE_HOLD_MS) this.leave();
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }

  private leave(): void {
    this.services.input.calibrated = this.playerCount;
    if (this.mode) this.scene.start('Game', { mode: this.mode });
    else this.scene.start('Menu');
  }

  private refresh(): void {
    const { status } = this.services.input;
    const cameraText = CAMERA_TEXT[status.state];
    if (cameraText) {
      this.heading.setText(this.failed ? '摄像头不可用' : '请稍候');
      this.hint.setText(this.failed && status.detail ? `${cameraText}\n（${status.detail}）` : cameraText);
    } else {
      // 提示跟着进度最慢的玩家走。
      const slowest = Math.min(...this.panels.map((p) => STEPS.indexOf(p.flow.step)));
      const [heading, hint] = this.stepText(STEPS[slowest]);
      this.heading.setText(heading);
      this.hint.setText(hint);
    }
    this.panels.forEach((p, i) => this.refreshHands(p, i, !cameraText));
  }

  private stepText(step: CalibrationStep): [string, string] {
    if (this.playerCount === 1 || step !== 'find_player') return STEP_TEXT[step];
    const found = this.panels.filter((p) => p.flow.step !== 'find_player').length;
    return [found === 0 ? '未检测到玩家' : '还差一名玩家', '请两人并排站在摄像头前方约 2 到 3 米处，不要互相遮挡'];
  }

  private refreshHands({ flow, labels }: PlayerPanel, player: number, cameraReady: boolean): void {
    const { step, raised, swung } = flow;
    const ok = step === 'swing' || step === 'done' ? swung : raised;
    const who = this.playerCount === 1 ? '' : player === 0 ? '左边玩家 ' : '右边玩家 ';
    for (const h of HANDS) {
      labels[h]
        .setVisible(cameraReady && step !== 'find_player')
        .setText(ok[h] ? `✓ ${who}${HAND_NAME[h]}识别成功` : `○ ${who}${HAND_NAME[h]}`)
        .setColor(ok[h] ? '#8dff9a' : '#ffffff');
    }
  }

  private showButtons(failed: boolean): void {
    this.clearButtons();
    const { input } = this.services;
    const items: [string, () => void][] = [];
    if (failed) items.push(['重试', () => input.retryMotion()]);
    else if (this.playerCount === 2) {
      items.push(['改为单人', () => this.scene.restart({ mode: this.mode, players: 1 })]);
    }
    items.push([
      '用遥控器或鼠标玩',
      () => {
        input.useManual();
        this.scene.start('Game', { mode: this.mode ?? 'classic' });
      },
    ]);
    items.push(['返回首页', () => this.scene.start('Menu')]);
    items.forEach(([label, onPress], i) =>
      this.button({ x: CENTER_X + (i - (items.length - 1) / 2) * 450, y: 880, width: 410, label, onPress }),
    );
  }
}
