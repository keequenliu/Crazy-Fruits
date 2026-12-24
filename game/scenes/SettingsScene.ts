import { DIFFICULTIES } from '../../shared/config/game';
import { SENSITIVITY } from '../../shared/config/gesture';
import type { Settings } from '../../shared/types/game';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X } from './BaseScene';

interface Option<K extends keyof Settings> {
  key: K;
  name: string;
  hint: string;
  choices: readonly (readonly [Settings[K], string])[];
  /** 改动后需要重新加载页面才生效。 */
  reload?: boolean;
  /** 只在电视应用里有意义。 */
  nativeOnly?: boolean;
}

const option = <K extends keyof Settings>(o: Option<K>) => o as unknown as Option<keyof Settings>;
const ON_OFF = [[true, '开'], [false, '关']] as const;

const OPTIONS = [
  option({
    key: 'music', name: '背景音乐', hint: '动感：电子、摇滚；功夫：笛子、琵琶、大鼓',
    choices: [['mix', '全部随机'], ['sport', '动感'], ['kungfu', '功夫'], ['off', '关']],
  }),
  option({ key: 'sound', name: '音效', hint: '切水果、炸弹和按钮的声音', choices: ON_OFF }),
  option({
    key: 'difficulty', name: '游戏难度', hint: '越难水果越快、炸弹越多、心越少',
    choices: (['easy', 'normal', 'hard'] as const).map((d) => [d, DIFFICULTIES[d].label] as const),
  }),
  option({
    key: 'sensitivity', name: '体感灵敏度', hint: '高：小幅挥动即可切到；低：不易误切',
    choices: (['low', 'medium', 'high'] as const).map((s) => [s, SENSITIVITY[s].label] as const),
  }),
  option({ key: 'mirror', name: '左右镜像', hint: '向左挥手光标却向右时，切换此项', choices: ON_OFF }),
  option({
    key: 'rotation', name: '画面旋转', hint: '举手时光标方向不对，或始终识别不到人时调整', nativeOnly: true,
    choices: [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']],
  }),
  option({
    key: 'acceleration', name: '识别加速', hint: '自动：实测后用更快的一种，GPU 出错时换回 CPU', nativeOnly: true,
    choices: [['auto', '自动'], ['cpu', 'CPU'], ['gpu', 'GPU']],
  }),
  option({
    key: 'renderScale', name: '画面清晰度', hint: '4K 更清晰，但可能变卡', reload: true,
    choices: [[1, '1080P'], [2, '4K']],
  }),
  option({ key: 'debug', name: '显示识别信息', hint: '游戏中显示骨骼和帧率', choices: ON_OFF }),
];

export class SettingsScene extends BaseScene {
  private needsReload = false;

  constructor() {
    super('Settings');
  }

  create(): void {
    this.setup();
    this.enableHands();
    this.needsReload = false;
    const { settings, native } = this.services;
    this.title(CENTER_X, 95, '设置', 84);
    const options = OPTIONS.filter((o) => native || !o.nativeOnly);
    const step = 80;
    const top = 225;
    this.panel(CENTER_X, top + ((options.length - 1) * step) / 2, 1640, options.length * step + 30);
    const refresh: (() => void)[] = [];
    options.forEach((o, i) => {
      const y = top + i * step;
      this.text(190, y, o.name, 40, { fontStyle: 'bold' }).setOrigin(0, 0.5);
      this.text(480, y, o.hint, 30, { color: '#ecd2a6' }).setOrigin(0, 0.5);
      const label = () => o.choices.find(([v]) => v === settings[o.key])?.[1] ?? '';
      const button = this.button({
        x: 1560, y, width: 300, height: 68, fontSize: 34, label: label(),
        onPress: () => {
          const at = o.choices.findIndex(([v]) => v === settings[o.key]);
          this.services.update(o.key, o.choices[(at + 1) % o.choices.length][0]);
          button.setLabel(label());
          if (o.reload) this.needsReload = true;
        },
      });
      refresh.push(() => button.setLabel(label()));
    });
    this.services.onSettingsChanged = () => refresh.forEach((f) => f());
    const actions: [string, () => void][] = [
      ['换背景', () => this.leave('Background')],
      ...(native ? [['网络设置', () => this.leave('Network')] as [string, () => void]] : []),
      ['返回首页', () => this.leave('Menu')],
    ];
    actions.forEach(([label, onPress], i) =>
      this.button({ x: CENTER_X + (i - (actions.length - 1) / 2) * 430, y: 1005, width: 400, height: 84, label, onPress }),
    );
  }

  protected override onKey(key: RemoteKey): void {
    if (key === 'back') this.leave('Menu');
    else super.onKey(key);
  }

  private leave(to: string): void {
    if (this.needsReload) window.location.reload();
    else this.scene.start(to);
  }
}
