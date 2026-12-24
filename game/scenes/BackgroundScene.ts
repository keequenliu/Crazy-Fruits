import { BACKGROUNDS, type BackgroundChoice } from '../../shared/config/themes';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

const W = 480;
const H = 270;

/** 挑选背景：选中后整个页面立即换上，所见即所得。 */
export class BackgroundScene extends BaseScene {
  constructor() {
    super('Background');
  }

  create(): void {
    this.setup();
    this.enableHands();
    this.title(CENTER_X, 95, '换背景', 90);
    const ring = this.add.graphics().setDepth(30);
    const mark = this.text(0, 0, '使用中', 30, { color: '#3a1500', backgroundColor: '#ffe14d', fontStyle: 'bold', padding: { x: 14, y: 6 } }).setDepth(31);

    const select = (choice: BackgroundChoice) => {
      this.services.update('background', choice);
      if (choice === 'random') this.services.shuffleBackground();
      this.backdrop.show(this.services.background);
      draw();
    };
    const spot = (i: number) => ({ x: CENTER_X + ((i % 3) - 1) * 570, y: 300 + Math.floor(i / 3) * 395 });
    BACKGROUNDS.forEach((b, i) => {
      const { x, y } = spot(i);
      this.add.graphics().fillStyle(0x000000, 0.5).fillRoundedRect(x - W / 2 - 12, y - H / 2 - 12, W + 24, H + 24, 18);
      const thumb = this.add.image(x, y, `thumb-${b.key}`).setDisplaySize(W, H).setInteractive({ useHandCursor: true });
      const button = this.button({ x, y: y + H / 2 + 22, width: 330, height: 78, fontSize: 36, label: b.name, onPress: () => select(b.key) });
      thumb.on('pointerdown', () => button.press());
      if (this.services.settings.background === b.key) this.focus(button, true);
    });
    const random = this.button({
      x: CENTER_X - 240, y: 1005, width: 440, height: 84, label: '每次随机换', onPress: () => select('random'),
    });
    this.button({ x: CENTER_X + 240, y: 1005, width: 440, height: 84, label: '返回首页', onPress: () => this.scene.start('Menu') });
    if (this.services.settings.background === 'random') this.focus(random, true);

    const draw = () => {
      const { background } = this.services.settings;
      const i = BACKGROUNDS.findIndex((b) => b.key === background);
      ring.clear();
      if (i < 0) {
        mark.setPosition(random.x, random.y - 56);
        return;
      }
      const { x, y } = spot(i);
      ring.lineStyle(10, 0xffe14d).strokeRoundedRect(x - W / 2 - 8, y - H / 2 - 8, W + 16, H + 16, 16);
      mark.setPosition(x + W / 2 - 56, y - H / 2 + 26);
    };
    draw();
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }
}
