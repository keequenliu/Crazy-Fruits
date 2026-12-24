import Phaser from 'phaser';
import { ALL_FRUITS } from '../../shared/config/game';
import { ART, THUMBS } from '../assets/files';
import { artKey, createTextures } from '../assets/textures';
import type { Services } from '../services';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const { width, height } = this.scale;
    const w = width * 0.36;
    const h = height * 0.018;
    const bar = this.add.graphics();
    this.load.on('progress', (p: number) => {
      bar.clear().fillStyle(0x4a2410).fillRoundedRect((width - w) / 2, height / 2, w, h, h / 2);
      bar.fillStyle(0xffa53a).fillRoundedRect((width - w) / 2, height / 2, Math.max(h, w * p), h, h / 2);
    });
    for (const name of [...ALL_FRUITS.map((f) => f.key), 'bomb']) this.load.image(artKey(name), ART[name]);
    for (const [name, url] of Object.entries(THUMBS)) this.load.image(`thumb-${name}`, url);
  }

  create(): void {
    const services = this.registry.get('services') as Services;
    createTextures(this.textures, services.settings.renderScale);
    window.__started = true;
    this.scene.start('Menu');
  }
}
