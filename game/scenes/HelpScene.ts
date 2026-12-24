import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

const HELP = [
  '1. 站在电视前约 2 米处，让摄像头能看到你的上半身和双手。',
  '2. 校准时举起双手，再左右手各挥一下。',
  '3. 挥动任意一只手切开水果，两只手可以同时切。',
  '4. 连续切中形成连击，一刀切中 3 个以上再加分，得分够了会补心。',
  '5. 经典模式：漏掉水果、切到带红叉的炸弹，各扣一颗心，用完结束。',
  '6. 限时模式有特殊水果：加时间、变慢、水果雨、双倍；最后切巨型南瓜。',
  '7. 双人游戏时两人并排站，左边的人主要切左侧，屏幕上方显示各自得分。',
  '8. 游戏中按遥控器“返回”或“确认”键暂停。',
  '9. 菜单可以用手选：挥手切开按钮上的水果，或把手停在按钮上一秒。',
  '没有摄像头时，也可以用遥控器方向键或鼠标切水果。',
];

export class HelpScene extends BaseScene {
  constructor() {
    super('Help');
  }

  create(): void {
    this.setup();
    this.enableHands();
    this.title(CENTER_X, 110, '操作说明', 84);
    this.panel(CENTER_X, 540, 1600, 740);
    HELP.forEach((line, i) => this.text(210, 220 + i * 71, line, 42).setOrigin(0, 0.5));
    this.button({ x: CENTER_X, y: 990, width: 420, label: '返回首页', onPress: () => this.scene.start('Menu') });
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.scene.start('Menu');
    else super.onKey(key);
  }
}
