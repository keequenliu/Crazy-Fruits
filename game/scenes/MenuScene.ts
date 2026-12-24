import { CAMERA_TEXT } from '../platform/cameraText';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X, CENTER_Y } from './BaseScene';

const HELP = [
  '1. 站在电视前约 2 米处，让摄像头能看到你的上半身和双手。',
  '2. 校准时举起双手，再左右手各挥一下。',
  '3. 挥动任意一只手切开水果，两只手可以同时切。',
  '4. 连续切中形成连击，一刀切中 3 个以上再加分，得分够了会补心。',
  '5. 经典模式：漏掉水果、切到带红叉的炸弹，各扣一颗心，用完结束。',
  '6. 限时模式有特殊水果：加时间、变慢、水果雨、双倍；最后切巨型石榴。',
  '7. 双人游戏时两人并排站，左边的人主要切左侧，页面上方显示各自得分。',
  '8. 游戏中按遥控器“返回”或“确认”键暂停。',
  '9. 菜单可以用手选：手停在按钮上一秒。',
  '没有摄像头时，也可以用遥控器方向键或鼠标切水果。',
];

export class MenuScene extends BaseScene {
  private help: Phaser.GameObjects.Container | null = null;
  private cameraHint!: Phaser.GameObjects.Text;

  constructor() {
    super('Menu');
  }

  create(): void {
    this.setup();
    this.help = null;
    const { native, input, storage } = this.services;
    // 首页就打开摄像头，走到电视前就能直接用手操作。
    input.startMotion(1);
    this.enableHands();
    this.cameraHint = this.text(CENTER_X, 455, '', 32, { color: '#d8fbff' });

    this.decorate();
    this.title(CENTER_X, 230, '疯狂的水果', 190);
    this.text(CENTER_X, 385, 'CRAZY FRUITS', 46, { color: '#d8fbff', fontStyle: 'bold', letterSpacing: 14 });

    ([1, 2] as const).forEach((players) =>
      this.button({
        x: CENTER_X + (players === 1 ? -245 : 245), y: 560, width: 450, height: 130, fontSize: 58, primary: true,
        label: players === 1 ? '单人游戏' : '双人游戏',
        onPress: () => this.scene.start('Mode', { players }),
      }),
    );
    const items: [string, () => void][] = [
      ['体感校准', () => this.scene.start('Calibration', { mode: null, players: 1 })],
      ['操作说明', () => this.showHelp()],
      ['成就与刀光', () => this.scene.start('Achievements')],
      ['历史成绩', () => this.scene.start('History', { mode: 'classic', players: 1 })],
      ['设置', () => this.scene.start('Settings')],
    ];
    if (native) {
      items.push(['摄像头检测', () => native.openDiagnostics()], ['退出游戏', () => native.exitApp()]);
    }
    const perRow = native ? 4 : 5;
    items.forEach(([label, onPress], i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      this.button({
        x: CENTER_X + (col - (perRow - 1) / 2) * 350, y: 740 + row * 125, width: 310, label, onPress,
      });
    });

    const best = ([1, 2] as const)
      .map((players) => [players === 1 ? '单人' : '双人', storage.stats({ mode: 'classic', players }).bestScore] as const)
      .filter(([, score]) => score > 0)
      .map(([name, score]) => `${name}最高分 ${score}`);
    this.text(CENTER_X, 1010, best.length > 0 ? `经典模式　${best.join('　')}` : '', 36, { color: '#ffe9a8' });
  }

  override update(): void {
    const { input } = this.services;
    const seen = input.playersReady(performance.now(), 1000, 1);
    const hint = seen ? '已识别到你：手停在按钮上一秒即可选择' : (CAMERA_TEXT[input.status.state] ?? '站到电视前约 2 米处，可以直接用手选择');
    if (this.cameraHint.text !== hint) this.cameraHint.setText(hint).setColor(seen ? '#8dff9a' : '#d8fbff');
  }

  protected override onKey(key: RemoteKey): void {
    if (this.help) {
      if (key === 'ok' || key === 'back') this.closeHelp();
      return;
    }
    if (key === 'back') this.services.native?.exitApp();
    else super.onKey(key);
  }

  private showHelp(): void {
    const shade = this.add.rectangle(CENTER_X, CENTER_Y, 1920, 1080, 0x02161d, 0.94).setInteractive();
    shade.on('pointerdown', () => this.closeHelp());
    const parts: Phaser.GameObjects.GameObject[] = [shade, this.title(CENTER_X, 160, '操作说明', 84)];
    HELP.forEach((line, i) => parts.push(this.text(270, 250 + i * 72, line, 42).setOrigin(0, 0.5)));
    parts.push(this.text(CENTER_X, 980, '按“确认”或“返回”关闭', 36, { color: '#ffe9a8' }));
    this.help = this.add.container(0, 0, parts).setDepth(200);
  }

  private closeHelp(): void {
    this.help?.destroy();
    this.help = null;
  }

  private decorate(): void {
    const spots: [string, number, number, number][] = [
      ['watermelon', 250, 330, 1.35],
      ['lemon', 455, 170, 1.05],
      ['kiwi', 330, 560, 1.1],
      ['orange', 1660, 330, 1.35],
      ['peach', 1470, 160, 1.1],
      ['apple', 1600, 580, 1.15],
    ];
    spots.forEach(([key, x, y, scale], i) => {
      const img = this.image(x, y, key).setAngle(i % 2 ? 12 : -14);
      img.setScale(img.scale * scale);
      this.tweens.add({
        targets: img, y: y - 26, angle: img.angle + 8, duration: 1500 + i * 170, yoyo: true, repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
  }
}
