import { HANDS, type HandId } from '../../shared/types/motion';
import { CalibrationFlow, type CalibrationStep } from '../gesture/CalibrationFlow';
import { HandCursors } from '../objects/HandCursors';
import { DebugOverlay } from '../objects/DebugOverlay';
import { CAMERA_TEXT, isCameraFailure } from '../platform/cameraText';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

const STEP_TEXT: Record<CalibrationStep, [string, string]> = {
  find_player: ['未检测到玩家', '请站在摄像头前方约 2 米处，露出上半身'],
  raise_hands: ['请抬起双手', '把双手举过肩膀，停一下'],
  swing: ['挥一挥双手', '左右手各快速挥动一次'],
  done: ['双手识别成功', '可以开始游戏'],
};
const HAND_NAME: Record<HandId, string> = { left: '左手', right: '右手' };
const DONE_HOLD_MS = 1300;

export class CalibrationScene extends BaseScene {
  private next: 'game' | 'menu' = 'game';
  private flow!: CalibrationFlow;
  private cursors!: HandCursors;
  private debug: DebugOverlay | null = null;
  private heading!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private handLabels!: Record<HandId, Phaser.GameObjects.Text>;
  private failed = false;
  private doneAt = 0;

  constructor() {
    super('Calibration');
  }

  create(data: { next: 'game' | 'menu' }): void {
    this.setup();
    this.next = data.next;
    this.flow = new CalibrationFlow();
    this.failed = false;
    this.doneAt = 0;

    this.title(CENTER_X, 120, '体感校准', 84);
    this.panel(CENTER_X, 480, 1240, 440);
    this.heading = this.text(CENTER_X, 370, '', 76, { fontStyle: 'bold' });
    this.hint = this.text(CENTER_X, 475, '', 42, {
      color: '#d8fbff', align: 'center', wordWrap: { width: 1140, useAdvancedWrap: true },
    });
    this.handLabels = {
      left: this.text(CENTER_X - 260, 610, '', 46, { fontStyle: 'bold' }),
      right: this.text(CENTER_X + 260, 610, '', 46, { fontStyle: 'bold' }),
    };
    this.cursors = new HandCursors(this, this.services);
    this.debug = this.services.settings.debug
      ? new DebugOverlay(this, this.services, this.text(0, 0, '', 26))
      : null;

    const { input } = this.services;
    input.onMotionFrame = (frame, now) => this.flow.onFrame(frame, now);
    input.startMotion();
    this.showButtons(false);
  }

  override update(_time: number, delta: number): void {
    const now = performance.now();
    const { gesture, input, audio } = this.services;
    gesture.tick(now);
    this.flow.tick(now);
    const before = this.flow.step;
    for (const s of gesture.takeSlashes()) this.flow.onSwing(s.hand);
    if (before !== 'done' && this.flow.step === 'done') {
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
    if (this.flow.step === 'done' && now - this.doneAt >= DONE_HOLD_MS) this.leave();
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }

  private leave(): void {
    this.scene.start(this.next === 'game' ? 'Game' : 'Menu');
  }

  private refresh(): void {
    const { status } = this.services.input;
    const { step, raised, swung } = this.flow;
    const cameraText = CAMERA_TEXT[status.state];
    if (cameraText) {
      this.heading.setText(this.failed ? '摄像头不可用' : '请稍候');
      this.hint.setText(this.failed && status.detail ? `${cameraText}\n（${status.detail}）` : cameraText);
    } else {
      this.heading.setText(STEP_TEXT[step][0]);
      this.hint.setText(STEP_TEXT[step][1]);
    }
    const ok = step === 'swing' || step === 'done' ? swung : raised;
    for (const h of HANDS) {
      const visible = !cameraText && step !== 'find_player';
      this.handLabels[h]
        .setVisible(visible)
        .setText(ok[h] ? `✓ ${HAND_NAME[h]}识别成功` : `○ ${HAND_NAME[h]}`)
        .setColor(ok[h] ? '#8dff9a' : '#ffffff');
    }
  }

  private showButtons(failed: boolean): void {
    this.clearButtons();
    const { input } = this.services;
    const items: [string, () => void][] = [];
    if (failed) items.push(['重试', () => input.retryMotion()]);
    items.push([
      '用遥控器或鼠标玩',
      () => {
        input.useManual();
        this.scene.start('Game');
      },
    ]);
    items.push(['返回首页', () => this.scene.start('Menu')]);
    items.forEach(([label, onPress], i) =>
      this.button({ x: CENTER_X + (i - (items.length - 1) / 2) * 450, y: 880, width: 410, label, onPress }),
    );
  }
}
