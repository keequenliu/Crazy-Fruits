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
  /** 按钮左侧的水果。挥手切开它等于按下按钮。 */
  icon?: string;
  /** 页面上已有的一个水果，作用同 icon。 */
  fruit?: { key: string; sprite: Phaser.GameObjects.Image };
  onPress: () => void;
}

const FONT = '"HarmonyOS Sans SC", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
/** 贴图四周留给阴影和高亮框的空间。 */
const PAD = 22;
const LIP = 9;

interface Skin {
  top: string;
  bottom: string;
  lip: string;
  border: string;
}
const PRIMARY: Skin = { top: '#ffa53a', bottom: '#ee4a12', lip: '#9c2503', border: '#ffe3a1' };
const PLAIN: Skin = { top: '#8f5128', bottom: '#5d2f12', lip: '#331604', border: '#d9a05a' };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 立体按钮贴图，同样大小和样式的按钮共用一张。 */
function skinTexture(scene: Phaser.Scene, w: number, h: number, primary: boolean, focused: boolean): string {
  const key = `button-${w}x${h}-${primary ? 'p' : 'n'}${focused ? 'f' : ''}`;
  if (scene.textures.exists(key)) return key;
  const scale = scene.cameras.main.zoom;
  const tex = scene.textures.createCanvas(key, Math.ceil((w + PAD * 2) * scale), Math.ceil((h + PAD * 2) * scale));
  if (!tex) throw new Error(`无法创建贴图 ${key}`);
  const ctx = tex.getContext();
  ctx.scale(scale, scale);
  ctx.translate(PAD, PAD);
  const skin = primary ? PRIMARY : PLAIN;
  const r = Math.min(h / 2, 34);
  ctx.save();
  ctx.shadowColor = focused ? 'rgba(255,214,64,0.95)' : 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = (focused ? 20 : 12) * scale;
  ctx.shadowOffsetY = (focused ? 0 : 5) * scale;
  ctx.fillStyle = skin.lip;
  roundRect(ctx, 0, 0, w, h, r);
  ctx.fill();
  ctx.restore();
  const face = ctx.createLinearGradient(0, 0, 0, h - LIP);
  face.addColorStop(0, skin.top);
  face.addColorStop(1, skin.bottom);
  ctx.fillStyle = face;
  roundRect(ctx, 0, 0, w, h - LIP, r);
  ctx.fill();
  const gloss = ctx.createLinearGradient(0, 4, 0, h * 0.5);
  gloss.addColorStop(0, 'rgba(255,255,255,0.42)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = gloss;
  roundRect(ctx, 7, 5, w - 14, h * 0.42, Math.min(r - 5, h * 0.21));
  ctx.fill();
  ctx.strokeStyle = focused ? '#ffe14d' : skin.border;
  ctx.lineWidth = focused ? 7 : 3;
  roundRect(ctx, 1.5, 1.5, w - 3, h - LIP - 3, r - 1.5);
  ctx.stroke();
  tex.refresh();
  return key;
}

export class Button {
  readonly x: number;
  readonly y: number;
  readonly zone: Phaser.GameObjects.Zone;
  /** 可以被切开的水果及其位置和大小。 */
  readonly fruit: { key: string; x: number; y: number; radius: number } | null;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly icon: Phaser.GameObjects.Image | null;
  private readonly sliceable: Phaser.GameObjects.Image | null;
  private readonly w: number;
  private readonly h: number;
  private readonly primary: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    options: ButtonOptions,
    private readonly onPress: () => void,
  ) {
    const { x, y, width, height = 92, label, primary = false, fontSize = 40, icon } = options;
    this.x = x;
    this.y = y;
    this.w = width;
    this.h = height;
    this.primary = primary;
    const zoom = scene.cameras.main.zoom;
    this.bg = scene.add.image(0, 0, skinTexture(scene, width, height, primary, false)).setScale(1 / zoom);
    const iconRadius = height * 0.62;
    const iconX = -width / 2 + height * 0.42;
    this.label = scene.add
      .text(icon ? height * 0.34 : 0, -LIP / 2, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: primary ? '#8a2400' : '#2a1003',
        strokeThickness: fontSize * 0.13,
        resolution: zoom,
        padding: { x: 6, y: 8 },
      })
      .setOrigin(0.5);
    this.container = scene.add.container(x, y, [this.bg, this.label]).setDepth(50);
    this.icon = icon ? scene.add.image(iconX, -6, icon).setAngle(-12) : null;
    if (icon && this.icon) {
      // 贴图边长是半径的 2.6 倍。
      this.icon.setScale((iconRadius * 2.6) / this.icon.width);
      this.container.add(this.icon);
      scene.tweens.add({ targets: this.icon, angle: 10, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.sliceable = this.icon ?? options.fruit?.sprite ?? null;
    if (icon) this.fruit = { key: icon, x: x + iconX, y: y - 6, radius: iconRadius };
    else if (options.fruit) {
      const { key, sprite } = options.fruit;
      this.fruit = { key, x: sprite.x, y: sprite.y, radius: sprite.displayWidth / 2.6 };
    } else this.fruit = null;
    this.zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: true }).setDepth(51);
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

  hideFruit(): void {
    this.sliceable?.setVisible(false);
  }

  setFocused(focused: boolean): void {
    this.bg.setTexture(skinTexture(this.scene, this.w, this.h, this.primary, focused));
    this.scene.tweens.add({ targets: this.container, scale: focused ? 1.06 : 1, duration: 110 });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    if (this.icon) this.scene.tweens.killTweensOf(this.icon);
    this.container.destroy();
    this.zone.destroy();
  }
}
