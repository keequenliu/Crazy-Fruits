import type { MotionListener, MotionSource, NativeApi } from '../../shared/interfaces/platform';

/** 电视端：摄像头和识别都在外壳里，网页只收结果。 */
export class NativeMotionSource implements MotionSource {
  readonly name = 'native';
  listener: MotionListener | null = null;

  constructor(private readonly api: NativeApi) {}

  start(listener: MotionListener): void {
    this.listener = listener;
    this.api.startCamera();
  }

  stop(): void {
    this.listener = null;
    this.api.stopCamera();
  }
}
