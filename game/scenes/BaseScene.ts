import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import { pointSegmentDistance } from '../collision/geometry';
import { Backdrop } from '../effects/Backdrop';
import { SliceEffects } from '../effects/SliceEffects';
import { DwellSelector } from '../input/DwellSelector';
import { HandCursors } from '../objects/HandCursors';
import type { ResultGroup } from '../../shared/types/game';
import type { SlashSegment } from '../../shared/types/motion';
import type { RemoteKey } from '../platform/keys';
import type { Services } from '../services';
import { Button, type ButtonOptions } from '../objects/Button';

export const FONT = '"HarmonyOS Sans SC", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
export const TITLE_FONT = `"ZCOOL KuaiLe", ${FONT}`;
export const CENTER_X = GAME_WIDTH / 2;
export const CENTER_Y = GAME_HEIGHT / 2;

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

/** 统一处理渲染倍率、文字、按钮焦点和按键注销。场景里一律使用 1920×1080 坐标。 */
export abstract class BaseScene extends Phaser.Scene {
  protected buttons: Button[] = [];
  protected focused: Button | null = null;
  /** 本页面放哪种音乐。 */
  protected readonly mood: 'menu' | 'game' = 'menu';
  protected backdrop!: Backdrop;
  protected effects!: SliceEffects;
  private readonly dwell = new DwellSelector<Button>();
  /** 已切开一个水果，正等动画播完再跳转。 */
  private leaving = false;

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
    this.leaving = false;
    this.dwell.reset();
    this.cameras.main.setOrigin(0, 0).setZoom(this.renderScale);
    this.cameras.main.fadeIn(200, 20, 8, 3);
    this.backdrop = new Backdrop(this, this.services.background, this.renderScale);
    this.effects = new SliceEffects(this, this.renderScale);
    this.services.music.play(this.mood);
    const unlisten = this.services.keys.listen((key) => this.onKey(key));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unlisten();
      this.services.onBackground = null;
      this.services.onSettingsChanged = null;
    });
  }

  /** 菜单类页面：显示双手光标，手停在按钮上，或挥手切开按钮上的水果，即可按下。遥控器照常可用。 */
  protected enableHands(): void {
    const cursors = new HandCursors(this, this.services);
    const update = (_time: number, delta: number) => {
      const now = performance.now();
      const { gesture, input } = this.services;
      gesture.tick(now);
      const slashes = gesture.takeSlashes();
      if (input.mode !== 'motion') return;
      this.sliceButtons(slashes);
      cursors.update(now, delta);
      this.selectByHand(cursors, now);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, update);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, update));
  }

  private sliceButtons(slashes: readonly SlashSegment[]): void {
    if (this.leaving) return;
    for (const s of slashes) {
      if (s.predicted) continue;
      const button = this.buttons.find((b) => b.fruit && pointSegmentDistance(b.fruit, s.from, s.to) < b.fruit.radius * 0.8);
      if (!button?.fruit) continue;
      this.leaving = true;
      this.focus(button, true);
      button.hideFruit();
      this.effects.slice(button.fruit, Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x));
      this.services.audio.slice(0);
      this.time.delayedCall(420, () => button.press());
      return;
    }
  }

  protected selectByHand(cursors: HandCursors, now: number): void {
    const pressed = this.dwell.update(cursors.points, this.buttons, now);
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
        padding: { x: 6, y: Math.ceil(size * 0.15) },
        // 背景可换，字要在亮色和暗色背景上都看得清。
        shadow: { offsetX: 0, offsetY: 2, color: 'rgba(0,0,0,0.75)', blur: 5, stroke: true, fill: true },
        ...style,
      })
      .setOrigin(0.5);
  }

  /** 带描边的标题字。 */
  protected title(x: number, y: number, content: string, size: number, color = '#ffe14d'): Phaser.GameObjects.Text {
    const label = this.text(x, y, content, size, {
      fontFamily: TITLE_FONT,
      fontStyle: 'bold',
      stroke: '#5a1a00',
      strokeThickness: size * 0.16,
      padding: { x: size * 0.14, y: size * 0.18 },
      // 切中时频繁出现的小字不加模糊阴影，生成更快。
      shadow: size < 80 ? undefined : { offsetX: 0, offsetY: size * 0.05, color: 'rgba(0,0,0,0.55)', blur: size * 0.08, stroke: true, fill: false },
    });
    // 由亮到深的竖向渐变，字面更立体。
    const { red: r, green: g, blue: b } = Phaser.Display.Color.HexStringToColor(color);
    const mix = (to: number, k: number) => `rgb(${[r, g, b].map((v) => Math.round(v + (to - v) * k)).join(',')})`;
    const fill = label.context.createLinearGradient(0, label.height * 0.2, 0, label.height * 0.85);
    fill.addColorStop(0, mix(255, 0.65));
    fill.addColorStop(0.5, color);
    fill.addColorStop(1, `rgb(${Math.round(r * 0.98)},${Math.round(g * 0.72)},${Math.round(b * 0.55)})`);
    return label.setFill(fill);
  }

  protected panel(x: number, y: number, w: number, h: number, alpha = 0.55): Phaser.GameObjects.Graphics {
    return this.add
      .graphics()
      .fillStyle(0x000000, alpha * 0.45)
      .fillRoundedRect(x - w / 2 + 4, y - h / 2 + 10, w, h, 34)
      .fillStyle(0x2b1206, Math.min(1, alpha + 0.2))
      .fillRoundedRect(x - w / 2, y - h / 2, w, h, 34)
      .lineStyle(4, 0xe0a355, 0.9)
      .strokeRoundedRect(x - w / 2, y - h / 2, w, h, 34)
      .lineStyle(2, 0xffe3a8, 0.22)
      .strokeRoundedRect(x - w / 2 + 8, y - h / 2 + 8, w - 16, h - 16, 27);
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
