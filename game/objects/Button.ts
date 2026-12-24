import type Phaser from 'phaser';
import type { Point } from '../../shared/types/motion';

export interface ButtonOptions {
  x: number;
  y: number;
  width: number;
  height?: number;
  label: string;
  /** 主按钮用强调色。 */
  primary?: boolean;
  fontSize?: number;
  onPress: () => void;
}

const FONT = '"HarmonyOS Sans SC", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

export class Button {
  readonly x: number;
  readonly y: number;
  readonly zone: Phaser.GameObjects.Zone;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly w: number;
  private readonly h: number;
  private readonly primary: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    options: ButtonOptions,
    private readonly onPress: () => void,
  ) {
    const { x, y, width, height = 92, label, primary = false, fontSize = 40 } = options;
    this.x = x;
    this.y = y;
    this.w = width;
    this.h = height;
    this.primary = primary;
    this.bg = scene.add.graphics();
    this.label = scene.add
      .text(0, 0, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color: '#ffffff',
        resolution: scene.cameras.main.zoom,
        padding: { x: 4, y: 8 },
      })
      .setOrigin(0.5);
    this.container = scene.add.container(x, y, [this.bg, this.label]).setDepth(50);
    this.zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: true }).setDepth(51);
    this.draw(false);
  }

  contains(p: Point): boolean {
    return Math.abs(p.x - this.x) <= this.w / 2 && Math.abs(p.y - this.y) <= this.h / 2;
  }

  press(): void {
    this.onPress();
  }

  setLabel(label: string): void {
    this.label.setText(label);
  }

  setFocused(focused: boolean): void {
    this.draw(focused);
    this.scene.tweens.add({ targets: this.container, scale: focused ? 1.06 : 1, duration: 110 });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy();
    this.zone.destroy();
  }

  private draw(focused: boolean): void {
    const { w, h } = this;
    const radius = Math.min(h / 2, 46);
    this.bg.clear();
    this.bg.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, radius);
    this.bg.fillStyle(this.primary ? 0xf26a1b : 0x0f5a6b, 1).fillRoundedRect(-w / 2, -h / 2, w, h, radius);
    if (focused) this.bg.lineStyle(8, 0xffe14d, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
  }
}
