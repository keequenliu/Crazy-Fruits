import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import type { CameraStatus, MotionListener, MotionSource } from '../../shared/interfaces/platform';
import type { PlayerCount } from '../../shared/types/game';
import type { MotionFrame, Point } from '../../shared/types/motion';
import type { PlayerTracker } from '../gesture/PlayerTracker';
import type { RemoteKey } from '../platform/keys';

export type InputMode = 'motion' | 'manual';

const REMOTE_STEP = 300;
const EDGE = 80;
const IDLE: CameraStatus = { state: 'idle', detail: '' };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 管理当前输入方式：体感，或鼠标与遥控器（没有摄像头时也能玩）。 */
export class InputManager implements MotionListener {
  mode: InputMode = 'manual';
  status: CameraStatus = IDLE;
  /** 已完成校准的人数；摄像头一直开着就不必每局重新校准。 */
  calibrated = 0;
  private running = false;
  private frameTimes: number[] = [];
  private remote: Point = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };

  constructor(
    private readonly tracker: PlayerTracker,
    private readonly source: MotionSource,
  ) {}

  startMotion(players: PlayerCount): void {
    this.mode = 'motion';
    if (this.running && players === this.tracker.count) return;
    this.stopMotion();
    this.running = true;
    this.tracker.setCount(players);
    this.source.start(this, players);
  }

  retryMotion(): void {
    this.stopMotion();
    this.startMotion(this.tracker.count);
  }

  stopMotion(): void {
    if (!this.running) return;
    this.running = false;
    this.source.stop();
    this.status = IDLE;
    this.frameTimes = [];
    this.calibrated = 0;
    this.tracker.reset();
  }

  useManual(): void {
    this.stopMotion();
    this.mode = 'manual';
    this.tracker.setCount(1);
    this.remote = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };
  }

  onFrames(frames: MotionFrame[]): void {
    if (!this.running) return;
    const now = performance.now();
    this.frameTimes.push(now);
    this.tracker.handleFrames(frames, now);
  }

  onStatus(status: CameraStatus): void {
    if (this.running) this.status = status;
  }

  /** 最近一秒收到的识别帧数。 */
  poseFps(now: number): number {
    while (this.frameTimes.length > 0 && now - this.frameTimes[0] > 1000) this.frameTimes.shift();
    return this.frameTimes.length;
  }

  /** 体感可用：摄像头在出画面，并且最近看到至少 need 名玩家。 */
  playersReady(now: number, withinMs: number, need: number): boolean {
    return this.mode === 'manual' || (this.status.state === 'streaming' && this.tracker.visible(now, withinMs) >= need);
  }

  pointer(p: Point): void {
    if (this.mode !== 'manual') return;
    const now = performance.now();
    this.tracker.players[0].pushHand('right', now, now, p);
    this.remote = { ...p };
  }

  /** 遥控器方向键：光标朝该方向切出一刀。 */
  remoteSlash(key: RemoteKey): void {
    if (this.mode !== 'manual') return;
    const dx = key === 'left' ? -1 : key === 'right' ? 1 : 0;
    const dy = key === 'up' ? -1 : key === 'down' ? 1 : 0;
    if (dx === 0 && dy === 0) return;
    const from = this.remote;
    const to = {
      x: clamp(from.x + dx * REMOTE_STEP, EDGE, GAME_WIDTH - EDGE),
      y: clamp(from.y + dy * REMOTE_STEP, EDGE, GAME_HEIGHT - EDGE),
    };
    if (to.x === from.x && to.y === from.y) return;
    this.remote = to;
    this.tracker.players[0].pushSlash('right', from, to, performance.now());
  }

  /** 手动模式下的光标位置。 */
  get manualCursor(): Point {
    return this.remote;
  }
}
