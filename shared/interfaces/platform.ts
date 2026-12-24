import type { MotionFrame } from '../types/motion';
import type { GameResult, GameStats, PlayerCount, ResultGroup, Settings } from '../types/game';

export type CameraState =
  | 'idle'
  | 'requesting_permission'
  | 'permission_denied'
  | 'no_camera'
  | 'opening'
  | 'streaming'
  | 'recovering'
  | 'error';

export interface CameraStatus {
  state: CameraState;
  /** 给玩家看的补充说明，例如系统返回的错误。 */
  detail: string;
}

/** 动作数据来源。游戏只依赖这个接口，不直接接触摄像头。 */
export interface MotionSource {
  readonly name: string;
  /** @param players 最多识别几个人；1 人时速度更快 */
  start(listener: MotionListener, players: PlayerCount): void;
  stop(): void;
}

export interface MotionListener {
  /** 每人一项；没有人时为空数组。 */
  onFrames(frames: MotionFrame[]): void;
  onStatus(status: CameraStatus): void;
}

export interface Storage {
  loadSettings(): Partial<Settings>;
  saveSettings(settings: Settings): void;
  saveResult(result: GameResult): void;
  /** 每种模式、单人和双人各自排名。 */
  topResults(limit: number, group: ResultGroup): GameResult[];
  stats(group: ResultGroup): GameStats;
}

/** 局域网功能的当前状态，由外壳提供。 */
export interface LanState {
  enabled: boolean;
  /** 本机在同步成绩里显示的名字。 */
  device: string;
  code: string;
  /** 手机浏览器访问的地址；空表示没有联网或没有启动。 */
  url: string;
  /** 已配对的另一台电视；空表示没有。 */
  peer: string;
  /** 最近一次同步的结果或错误。 */
  message: string;
}

/** 安卓外壳注入到网页的对象（window.CrazyFruitsNative）。参数和返回值只用字符串。 */
export interface NativeApi {
  startCamera(players: number): void;
  stopCamera(): void;
  loadSettings(): string;
  saveSettings(json: string): void;
  saveResult(json: string): void;
  topResults(limit: number, mode: string, players: number): string;
  stats(mode: string, players: number): string;
  /** LanState 的 JSON。 */
  lanState(): string;
  setLanEnabled(enabled: boolean): void;
  syncNow(): void;
  forgetPeer(): void;
  openDiagnostics(): void;
  exitApp(): void;
}

/** 游戏暴露给外壳调用的对象（window.CrazyFruitsWeb）。 */
export interface WebApi {
  onPose(frames: MotionFrame[]): void;
  onCameraStatus(status: CameraStatus): void;
  onKey(key: string): void;
  /** 手机页面改了设置，只含改动的项。 */
  onSettings(changes: Partial<Settings>): void;
  onLifecycle(state: 'pause' | 'resume'): void;
}
