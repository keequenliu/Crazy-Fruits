import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import { BACKGROUNDS, type BackgroundKey, type BackgroundSpec } from '../../shared/config/themes';
import { BACKGROUND_FILES } from '../assets/files';

const textureKey = (key: BackgroundKey) => `bg-${key}`;
export const backgroundSpec = (key: BackgroundKey): BackgroundSpec => BACKGROUNDS.find((b) => b.key === key) ?? BACKGROUNDS[0];

/** 全屏背景和飘落物。背景图较大，只保留正在用的一张。 */
export class Backdrop {
  private image: Phaser.GameObjects.Image | null = null;
  private drift: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private wanted: BackgroundKey;
  private closed = false;

  constructor(private readonly scene: Phaser.Scene, key: BackgroundKey, private readonly renderScale: number) {
    this.wanted = key;
    scene.events.once('shutdown', () => (this.closed = true));
    this.show(key);
  }

  show(key: BackgroundKey): void {
    this.wanted = key;
    const { textures } = this.scene;
    if (textures.exists(textureKey(key))) return this.apply(key);
    const file = new Image();
    file.onload = () => {
      // 加载期间可能又换了一张，或已离开页面。
      if (this.wanted !== key || this.closed) return;
      if (!textures.exists(textureKey(key))) textures.addImage(textureKey(key), file);
      this.apply(key);
    };
    file.src = BACKGROUND_FILES[key];
  }

  private apply(key: BackgroundKey): void {
    const { scene } = this;
    const image = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, textureKey(key)).setDepth(-100);
    // 略放大，屏幕震动时不露边。
    image.setDisplaySize(GAME_WIDTH * 1.03, GAME_HEIGHT * 1.03);
    this.image?.destroy();
    this.image = image;
    for (const b of BACKGROUNDS) if (b.key !== key && scene.textures.exists(textureKey(b.key))) scene.textures.remove(textureKey(b.key));

    this.drift?.destroy();
    const u = 1 / this.renderScale;
    this.drift = scene.add
      .particles(0, 0, 'petal', {
        x: { min: -100, max: GAME_WIDTH },
        y: -30,
        speedX: { min: 20, max: 90 },
        speedY: { min: 45, max: 110 },
        rotate: { start: 0, end: 300 },
        scale: { min: 0.3 * u, max: 0.8 * u },
        alpha: { start: 0.55, end: 0.1 },
        lifespan: 12_000,
        frequency: 900,
        tint: backgroundSpec(key).drift,
        advance: 10_000,
      })
      .setDepth(-90);
  }
}
