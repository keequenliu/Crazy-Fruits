import type { MotionSource, WebApi } from '../shared/interfaces/platform';
import type { Settings } from '../shared/types/game';
import { PlayerTracker } from './gesture/PlayerTracker';
import { InputManager } from './input/InputManager';
import { NativeMotionSource } from './input/NativeMotionSource';
import { AudioManager } from './managers/AudioManager';
import { RemoteKeys, type RemoteKey } from './platform/keys';
import { NativeStorage, sanitizeSettings, WebStorage } from './platform/storage';

const native = window.CrazyFruitsNative;
const nativeSource = native ? new NativeMotionSource(native) : null;

async function webSource(): Promise<MotionSource> {
  if (__WEBCAM__) {
    const { WebcamMotionSource } = await import('./input/WebcamMotionSource');
    return new WebcamMotionSource();
  }
  return {
    name: 'none',
    start: (l) => l.onStatus({ state: 'no_camera', detail: '此版本需要在电视应用中运行' }),
    stop: () => {},
  };
}

/** 各场景共用的服务，启动时创建一次。 */
export class Services {
  readonly native = native;
  readonly keys = new RemoteKeys();
  readonly audio = new AudioManager();
  readonly gesture = new PlayerTracker();
  readonly storage = native ? new NativeStorage(native) : new WebStorage();
  readonly settings: Settings = sanitizeSettings(this.storage.loadSettings());
  readonly input: InputManager;
  /** 应用切到后台时由外壳通知，场景可据此暂停。 */
  onBackground: (() => void) | null = null;
  /** 手机页面改了设置时通知，设置页据此刷新。 */
  onSettingsChanged: (() => void) | null = null;

  private constructor(source: MotionSource) {
    this.input = new InputManager(this.gesture, source);
    this.applySettings();
    window.CrazyFruitsWeb = this.webApi();
    document.addEventListener('visibilitychange', () => this.lifecycle(document.hidden ? 'pause' : 'resume'));
  }

  static async create(): Promise<Services> {
    return new Services(nativeSource ?? (await webSource()));
  }

  update<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings[key] = value;
    this.storage.saveSettings(this.settings);
    this.applySettings();
  }

  /** 手机页面发来的改动；和存储里的值一样逐项校验。 */
  private mergeSettings(changes: Partial<Settings>): void {
    Object.assign(this.settings, sanitizeSettings({ ...this.settings, ...changes }));
    this.storage.saveSettings(this.settings);
    this.applySettings();
    this.onSettingsChanged?.();
  }

  private applySettings(): void {
    this.audio.enabled = this.settings.sound;
    this.gesture.configure(this.settings.sensitivity, this.settings.mirror);
  }

  private lifecycle(state: 'pause' | 'resume'): void {
    if (state === 'pause') {
      this.audio.suspend();
      this.onBackground?.();
    } else this.audio.resume();
  }

  private webApi(): WebApi {
    return {
      onPose: (frames) => nativeSource?.listener?.onFrames(frames),
      onCameraStatus: (status) => nativeSource?.listener?.onStatus(status),
      onKey: (key) => this.keys.emit(key as RemoteKey),
      onSettings: (changes) => this.mergeSettings(changes),
      onLifecycle: (state) => this.lifecycle(state),
    };
  }
}
