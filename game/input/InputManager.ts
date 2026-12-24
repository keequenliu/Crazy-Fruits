import { GAME_HEIGHT, GAME_WIDTH } from '../../shared/config/game';
import type { CameraStatus, MotionListener, MotionSource } from '../../shared/interfaces/platform';
import type { MotionFrame, Point } from '../../shared/types/motion';
import type { GestureEngine } from '../gesture/GestureEngine';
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
  onMotionFrame: ((frame: MotionFrame, now: number) => void) | null = null;
  private running = false;
  private frameTimes: number[] = [];
  private remote: Point = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };

  constructor(
    private readonly engine: GestureEngine,
    private readonly source: MotionSource,
  ) {}

  startMotion(): void {
    this.mode = 'motion';
    if (this.running) return;
    this.running = true;
    this.engine.reset();
    this.source.start(this);
  }

  retryMotion(): void {
    this.stopMotion();
    this.startMotion();
  }

  stopMotion(): void {
    if (!this.running) return;
    this.running = false;
    this.source.stop();
    this.status = IDLE;
    this.frameTimes = [];
    this.engine.reset();
  }

  useManual(): void {
    this.stopMotion();
    this.mode = 'manual';
    this.engine.reset();
    this.remote = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };
  }

  onFrame(frame: MotionFrame): void {
    if (!this.running) return;
    const now = performance.now();
    this.frameTimes.push(now);
    this.engine.handleFrame(frame, now);
    this.onMotionFrame?.(frame, now);
  }

  onStatus(status: CameraStatus): void {
    if (this.running) this.status = status;
  }

  /** 最近一秒收到的识别帧数。 */
  poseFps(now: number): number {
    while (this.frameTimes.length > 0 && now - this.frameTimes[0] > 1000) this.frameTimes.shift();
    return this.frameTimes.length;
  }

  /** 体感可用：摄像头在出画面，并且最近看到玩家。 */
  playerReady(now: number, withinMs: number): boolean {
    return this.mode === 'manual' || (this.status.state === 'streaming' && this.engine.playerVisible(now, withinMs));
  }

  pointer(p: Point): void {
    if (this.mode !== 'manual') return;
    const now = performance.now();
    this.engine.pushHand('right', now, now, p);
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
    this.engine.pushSlash('right', from, to, performance.now());
  }

  /** 手动模式下的光标位置。 */
  get manualCursor(): Point {
    return this.remote;
  }
}
