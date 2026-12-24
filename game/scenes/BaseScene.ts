import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import { DwellSelector } from '../input/DwellSelector';
import { HandCursors } from '../objects/HandCursors';
import type { ResultGroup } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import type { Services } from '../services';
import { Button, type ButtonOptions } from '../objects/Button';

export const FONT = '"HarmonyOS Sans SC", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
export const CENTER_X = GAME_WIDTH / 2;
export const CENTER_Y = GAME_HEIGHT / 2;

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

/** 统一处理渲染倍率、文字、按钮焦点和按键注销。场景里一律使用 1920×1080 坐标。 */
export abstract class BaseScene extends Phaser.Scene {
  protected buttons: Button[] = [];
  protected focused: Button | null = null;
  private readonly dwell = new DwellSelector<Button>();

  protected get services(): Services {
    return this.registry.get('services') as Services;
  }

  protected get renderScale(): number {
    return this.services.settings.renderScale;
  }

  /** 各场景 create 的第一步。 */
  protected setup(): void {
    this.buttons = [];
    this.focused = null;
    this.dwell.reset();
    this.cameras.main.setOrigin(0, 0).setZoom(this.renderScale);
    this.image(CENTER_X, CENTER_Y, 'background').setDepth(-100);
    const unlisten = this.services.keys.listen((key) => this.onKey(key));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unlisten();
      this.services.onBackground = null;
      this.services.onSettingsChanged = null;
    });
  }

  /** 菜单类页面：显示双手光标，手停在按钮上即可按下。遥控器照常可用。 */
  protected enableHands(): void {
    const cursors = new HandCursors(this, this.services);
    const update = (_time: number, delta: number) => {
      const now = performance.now();
      const { gesture, input } = this.services;
      gesture.tick(now);
      gesture.takeSlashes();
      if (input.mode !== 'motion') return;
      cursors.update(now, delta);
      this.selectByHand(cursors, now, delta);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, update);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, update));
  }

  protected selectByHand(cursors: HandCursors, now: number, delta: number): void {
    const pressed = this.dwell.update(cursors.points, this.buttons, now, delta);
    const { state } = this.dwell;
    if (state) {
      this.focus(state.target);
      cursors.drawProgress(state.at, state.progress);
    }
    pressed?.press();
  }

  protected onKey(key: RemoteKey): void {
    if (key === 'ok') this.focused?.press();
    else if (key !== 'back') this.moveFocus(key);
  }

  /** 贴图按渲染倍率生成，显示时缩回设计尺寸。 */
  protected image(x: number, y: number, key: string): Phaser.GameObjects.Image {
    return this.add.image(x, y, key).setScale(1 / this.renderScale);
  }

  protected text(x: number, y: number, content: string, size: number, style: TextStyle = {}): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, content, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: '#ffffff',
        resolution: this.renderScale,
        padding: { x: 4, y: Math.ceil(size * 0.15) },
        ...style,
      })
      .setOrigin(0.5);
  }

  /** 带描边的标题字。 */
  protected title(x: number, y: number, content: string, size: number, color = '#ffe14d'): Phaser.GameObjects.Text {
    return this.text(x, y, content, size, {
      color,
      fontStyle: 'bold',
      stroke: '#7a2b00',
      strokeThickness: size * 0.14,
      padding: { x: size * 0.1, y: size * 0.2 },
    });
  }

  protected panel(x: number, y: number, w: number, h: number, alpha = 0.55): Phaser.GameObjects.Graphics {
    return this.add
      .graphics()
      .fillStyle(0x04222c, alpha)
      .fillRoundedRect(x - w / 2, y - h / 2, w, h, 36);
  }

  protected button(options: ButtonOptions): Button {
    const button = new Button(this, options, () => {
      this.services.audio.confirm();
      options.onPress();
    });
    button.zone.on('pointerover', () => this.focus(button));
    button.zone.on('pointerdown', () => {
      this.focus(button);
      button.press();
    });
    this.buttons.push(button);
    if (!this.focused) this.focus(button, true);
    return button;
  }

  protected clearButtons(): void {
    this.dwell.reset();
    for (const b of this.buttons) b.destroy();
    this.buttons = [];
    this.focused = null;
  }

  protected focus(button: Button, silent = false): void {
    if (this.focused === button) return;
    this.focused?.setFocused(false);
    this.focused = button;
    button.setFocused(true);
    if (!silent) this.services.audio.move();
  }

  /** 开始一局：已校准的玩家还在摄像头前就直接开局，否则先校准。 */
  protected play({ mode, players }: ResultGroup): void {
    const { input } = this.services;
    const ready = input.mode === 'manual' || (input.calibrated === players && input.playersReady(performance.now(), 1000, players));
    if (ready) this.scene.start('Game', { mode });
    else this.scene.start('Calibration', { mode, players });
  }

  /** 焦点移到该方向上最近的按钮。 */
  private moveFocus(key: RemoteKey): void {
    const from = this.focused;
    if (!from) return;
    let best: Button | null = null;
    let bestCost = Infinity;
    for (const b of this.buttons) {
      const dx = b.x - from.x;
      const dy = b.y - from.y;
      const [along, across] =
        key === 'left' ? [-dx, dy] : key === 'right' ? [dx, dy] : key === 'up' ? [-dy, dx] : [dy, dx];
      if (along < 8) continue;
      const cost = along + Math.abs(across) * 2;
      if (cost < bestCost) [best, bestCost] = [b, cost];
    }
    if (best) this.focus(best);
  }
}
