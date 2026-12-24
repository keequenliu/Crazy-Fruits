import type { MotionFrame } from '../types/motion';
import type { GameResult, GameStats, Settings } from '../types/game';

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
  start(listener: MotionListener): void;
  stop(): void;
}

export interface MotionListener {
  onFrame(frame: MotionFrame): void;
  onStatus(status: CameraStatus): void;
}

export interface Storage {
  loadSettings(): Partial<Settings>;
  saveSettings(settings: Settings): void;
  saveResult(result: GameResult): void;
  topResults(limit: number): GameResult[];
  stats(): GameStats;
}

/** 安卓外壳注入到网页的对象（window.CrazyFruitsNative）。参数和返回值只用字符串。 */
export interface NativeApi {
  startCamera(): void;
  stopCamera(): void;
  loadSettings(): string;
  saveSettings(json: string): void;
  saveResult(json: string): void;
  topResults(limit: number): string;
  stats(): string;
  openDiagnostics(): void;
  exitApp(): void;
}

/** 游戏暴露给外壳调用的对象（window.CrazyFruitsWeb）。 */
export interface WebApi {
  onPose(frame: MotionFrame): void;
  onCameraStatus(status: CameraStatus): void;
  onKey(key: string): void;
  onLifecycle(state: 'pause' | 'resume'): void;
}
