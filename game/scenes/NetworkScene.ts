import type Phaser from 'phaser';
import qrcode from 'qrcode-generator';
import type { LanState } from '../../shared/interfaces/platform';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

const QR_SIZE = 400;
const REFRESH_MS = 1000;

/** 局域网开关、手机访问地址和两台电视的配对状态。只在电视应用里有。 */
export class NetworkScene extends BaseScene {
  private shown = '';

  constructor() {
    super('Network');
  }

  create(): void {
    this.setup();
    this.enableHands();
    this.shown = '';
    this.refresh();
    this.time.addEvent({ delay: REFRESH_MS, loop: true, callback: () => this.refresh() });
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Settings');
    else super.onKey(key);
  }

  /** 状态由外壳在后台更新，有变化才重画。 */
  private refresh(): void {
    const json = this.services.native?.lanState() ?? '{}';
    if (json === this.shown) return;
    this.shown = json;
    const focused = this.focused ? this.buttons.indexOf(this.focused) : 0;
    this.clearButtons();
    this.children.list.filter((o) => o.name === 'state').forEach((o) => o.destroy());
    this.draw(JSON.parse(json) as LanState);
    const again = this.buttons[Math.min(focused, this.buttons.length - 1)];
    if (again) this.focus(again, true);
  }

  private draw(s: LanState): void {
    const { native } = this.services;
    const mark = <T extends Phaser.GameObjects.GameObject>(o: T): T => o.setName('state');
    const line = (y: number, content: string, size = 38, color = '#ffffff') =>
      mark(this.text(240, y, content, size, { color, lineSpacing: 12 }).setOrigin(0, 0.5));
    mark(this.title(CENTER_X, 115, '网络设置', 90));
    mark(this.panel(CENTER_X, 520, 1560, 620));

    if (!s.enabled) {
      line(330, '局域网功能已关闭', 50, '#ffe9a8');
      line(520, '打开后，同一个无线网络里的手机可以查看成绩、设备状态，\n修改游戏设置；两台装了本游戏的电视可以同步成绩。');
      line(700, '只传成绩、状态和设置，摄像头画面不会离开电视。', 34, '#b9dfe6');
    } else if (!s.url) {
      line(400, '电视没有连接到局域网', 50, '#ffe9a8');
      line(520, s.message || '请在电视的系统设置里连接无线网络或插上网线。');
    } else {
      line(290, `本机：${s.device}`, 44, '#ffe9a8');
      line(375, '手机连同一个无线网络，扫码或在浏览器打开：', 34, '#d8fbff');
      line(445, s.url, 50);
      line(525, `访问码　${s.code}`, 50, '#ffe14d');
      line(640, s.peer ? `已配对电视：${s.peer}` : '还没有配对另一台电视。\n在手机页面里填写那台电视的地址和访问码即可。', 34);
      line(745, s.message, 34, '#b9dfe6');
      this.drawQr(`${s.url}/#${s.code}`).setName('state');
    }

    const actions: [string, () => void][] = [
      [s.enabled ? '关闭局域网' : '打开局域网', () => native?.setLanEnabled(!s.enabled)],
    ];
    if (s.enabled && s.peer) actions.push(['立即同步', () => native?.syncNow()], ['取消配对', () => native?.forgetPeer()]);
    actions.push(['返回设置', () => this.scene.start('Settings')]);
    actions.forEach(([label, onPress], i) =>
      this.button({
        x: CENTER_X + (i - (actions.length - 1) / 2) * 410, y: 930, width: 380, label,
        onPress: () => {
          onPress();
          if (this.scene.isActive()) this.refresh();
        },
      }),
    );
  }

  private drawQr(content: string): Phaser.GameObjects.Graphics {
    const code = qrcode(0, 'M');
    code.addData(content);
    code.make();
    const n = code.getModuleCount();
    // 四周留 4 格空白，这是扫码识别所需的边距。
    const cell = QR_SIZE / (n + 8);
    const left = 1440 - QR_SIZE / 2;
    const top = 510 - QR_SIZE / 2;
    const g = this.add.graphics().fillStyle(0xffffff).fillRect(left, top, QR_SIZE, QR_SIZE).fillStyle(0x000000);
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (code.isDark(r, c)) g.fillRect(left + (c + 4) * cell, top + (r + 4) * cell, cell + 0.5, cell + 0.5);
    return g;
  }
}
