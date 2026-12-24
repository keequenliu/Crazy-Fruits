import Phaser from 'phaser';
import { createTextures } from '../assets/textures';
import type { Services } from '../services';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const services = this.registry.get('services') as Services;
    createTextures(this.textures, services.settings.renderScale);
    window.__started = true;
    this.scene.start('Menu');
  }
}
