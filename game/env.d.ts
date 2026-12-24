/// <reference types="vite/client" />
import type { NativeApi, WebApi } from '../shared/interfaces/platform';

declare global {
  /** 构建时常量：是否包含电脑摄像头识别（安卓包为 false）。 */
  const __WEBCAM__: boolean;
  interface Window {
    CrazyFruitsNative?: NativeApi;
    CrazyFruitsWeb?: WebApi;
    __started?: boolean;
  }
}
