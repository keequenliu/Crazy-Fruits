export type BackgroundKey = 'dojo' | 'bamboo' | 'ink' | 'beach' | 'canyon' | 'neon';
/** random：每次回到首页换一张。 */
export type BackgroundChoice = BackgroundKey | 'random';

export interface BackgroundSpec {
  key: BackgroundKey;
  name: string;
  /** 飘落物的颜色。 */
  drift: number;
  /** 背景是平面墙时，水果在上面投下影子。 */
  wall?: boolean;
}

export const BACKGROUNDS: readonly BackgroundSpec[] = [
  { key: 'dojo', name: '木板道场', drift: 0xffd9a0, wall: true },
  { key: 'bamboo', name: '竹林晨光', drift: 0xb8e068 },
  { key: 'ink', name: '水墨山河', drift: 0xe88a92 },
  { key: 'beach', name: '夏日海滩', drift: 0xffffff },
  { key: 'canyon', name: '大峡谷日落', drift: 0xffb870 },
  { key: 'neon', name: '霓虹都市', drift: 0x7fe3ff },
];

export type MusicStyle = 'sport' | 'kungfu';
export type MusicChoice = 'mix' | MusicStyle | 'off';

export interface TrackSpec {
  /** 文件名：game/assets/music/<key>.ogg */
  key: string;
  name: string;
  style: MusicStyle | 'menu';
}

export const TRACKS: readonly TrackSpec[] = [
  { key: 'fruit-market', name: '水果市集', style: 'menu' },
  { key: 'juice-rush', name: '果汁冲刺', style: 'sport' },
  { key: 'full-heat', name: '热力全开', style: 'sport' },
  { key: 'field-sprint', name: '极速闪切', style: 'sport' },
  { key: 'mountain-gate', name: '山门晨练', style: 'kungfu' },
  { key: 'drunken-step', name: '醉步', style: 'kungfu' },
  { key: 'arena-showdown', name: '擂台争锋', style: 'kungfu' },
];
