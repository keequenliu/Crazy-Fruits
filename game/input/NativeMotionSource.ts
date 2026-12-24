import type { MotionListener, MotionSource, NativeApi } from '../../shared/interfaces/platform';
import type { PlayerCount } from '../../shared/types/game';

/** 电视端：摄像头和识别都在外壳里，网页只收结果。 */
export class NativeMotionSource implements MotionSource {
  readonly name = 'native';
  listener: MotionListener | null = null;

  constructor(private readonly api: NativeApi) {}

  start(listener: MotionListener, players: PlayerCount): void {
    this.listener = listener;
    this.api.startCamera(players);
  }

  stop(): void {
    this.listener = null;
    this.api.stopCamera();
  }
}
