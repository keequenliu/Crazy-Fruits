import { copyFileSync, cpSync, createReadStream, existsSync, mkdirSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;
const modelFile = resolve(root, 'android/app/src/main/assets/pose_landmarker_lite.task');
const wasmDir = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm');

/** 电脑浏览器用摄像头试玩时需要的识别文件；安卓包用原生识别，不带这些文件。 */
function webcamAssets(): Plugin {
  const copy = (outDir: string) => {
    mkdirSync(resolve(outDir, 'mediapipe'), { recursive: true });
    cpSync(wasmDir, resolve(outDir, 'mediapipe/wasm'), { recursive: true });
    copyFileSync(modelFile, resolve(outDir, 'mediapipe/pose_landmarker_lite.task'));
  };
  return {
    name: 'webcam-assets',
    configureServer(server) {
      server.middlewares.use('/mediapipe', (req, res, next) => {
        const name = basename((req.url ?? '').split('?')[0]);
        const file = name.endsWith('.task') ? modelFile : resolve(wasmDir, name);
        if (!existsSync(file)) return next();
        const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
        res.setHeader('Content-Type', type);
        createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      if (options.dir) copy(options.dir);
    },
  };
}

export default defineConfig(({ mode }) => {
  const android = mode === 'android';
  return {
    root: resolve(root, 'game'),
    base: './',
    publicDir: false,
    define: { __WEBCAM__: JSON.stringify(!android) },
    plugins: android ? [] : [webcamAssets()],
    server: { host: true, fs: { allow: [root] } },
    build: {
      outDir: resolve(root, android ? 'android/app/src/main/assets/www' : 'dist'),
      emptyOutDir: true,
      // 电视 WebView 版本未知，语法尽量保守。
      target: 'chrome80',
      chunkSizeWarningLimit: 2000,
    },
    test: { root, include: ['tests/**/*.test.ts'] },
  };
});
