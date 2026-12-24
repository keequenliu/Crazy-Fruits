import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { MotionListener, MotionSource } from '../../shared/interfaces/platform';
import type { PlayerCount } from '../../shared/types/game';
import { toMotionFrame } from './landmarks';

/** 电脑浏览器：用电脑摄像头和同一个识别模型试玩，不需要电视。 */
export class WebcamMotionSource implements MotionSource {
  readonly name = 'webcam';
  private run = 0;
  private stream: MediaStream | null = null;
  private landmarker: PoseLandmarker | null = null;

  start(listener: MotionListener, players: PlayerCount): void {
    this.stop();
    void this.open(listener, players, this.run);
  }

  stop(): void {
    this.run++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.landmarker?.close();
    this.landmarker = null;
  }

  private async open(listener: MotionListener, players: PlayerCount, run: number): Promise<void> {
    const stale = () => run !== this.run;
    try {
      listener.onStatus({ state: 'requesting_permission', detail: '' });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      if (stale()) return stream.getTracks().forEach((t) => t.stop());
      this.stream = stream;
      listener.onStatus({ state: 'opening', detail: '' });

      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const base = new URL('mediapipe/', document.baseURI).href;
      const landmarker = await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(`${base}wasm`), {
        baseOptions: { modelAssetPath: `${base}pose_landmarker_lite.task`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: players,
      });
      if (stale()) return landmarker.close();
      this.landmarker = landmarker;

      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      if (stale()) return;
      listener.onStatus({ state: 'streaming', detail: '' });
      stream.getVideoTracks()[0].onended = () => {
        if (!stale()) listener.onStatus({ state: 'error', detail: '摄像头已断开' });
      };

      let last = -1;
      const loop = () => {
        if (stale()) return;
        if (video.currentTime !== last && video.videoWidth > 0) {
          last = video.currentTime;
          const now = performance.now();
          const result = landmarker.detectForVideo(video, now);
          const aspect = video.videoWidth / video.videoHeight;
          listener.onFrames(result.landmarks.map((marks) => toMotionFrame(marks, now, aspect)));
        }
        requestAnimationFrame(loop);
      };
      loop();
    } catch (e) {
      if (stale()) return;
      const name = e instanceof DOMException ? e.name : '';
      const state =
        name === 'NotAllowedError' ? 'permission_denied' : name === 'NotFoundError' ? 'no_camera' : 'error';
      listener.onStatus({ state, detail: e instanceof Error ? e.message : String(e) });
    }
  }
}
