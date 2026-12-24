# 疯狂的水果 Crazy Fruits

面向华为智慧屏的双手体感切水果游戏：站在电视前挥动双手切开水果，躲开炸弹。摄像头画面只在本机识别，应用没有联网权限。

首期目标设备是 Vision 智慧屏 4 SE（65 英寸）。**尚未在真实电视上验证**，第三方应用能否使用这台电视的摄像头仍是最大的未知数，请先按[安装与检测](docs/deployment/install.md)运行摄像头检测。

## 在电脑上试玩

需要 Node.js 22。

```bash
npm ci
npm run dev
```

用浏览器打开终端里显示的 `http://localhost:5173`。有摄像头就能直接体感玩，识别模型与电视端相同；没有摄像头时，在校准页选“用遥控器或鼠标玩”。

## 构建电视安装包

每次提交 PR 或合并到 main，GitHub Actions 会自动测试并生成 `crazy-fruits-apk`。本机构建需要 JDK 17 和 Android SDK 35：

```bash
npm ci
npm run build:android-assets
cd android && ./gradlew assembleDebug
```

## 目录

| 目录 | 内容 |
|---|---|
| `game/` | Phaser 4 游戏：场景、规则、碰撞、手势识别、输入 |
| `shared/` | 游戏与外壳共用的类型、接口和参数 |
| `android/` | 电视外壳（安卓应用）：摄像头、姿态识别、SQLite、检测页 |
| `tests/` | 手势、规则、校准流程的自动测试 |
| `docs/` | [架构](docs/design/architecture.md)、[接口](docs/api/motion-protocol.md)、[安装与检测](docs/deployment/install.md)、[待确认问题](docs/open-questions.md) |

常用命令：`npm test`、`npm run typecheck`、`npm run build`。

手感和规则的参数都在 `shared/config/`：`gesture.ts` 管挥动判定和控制区域，`game.ts` 管水果、难度和计分。

## 第三方组件

- [Phaser](https://phaser.io)，MIT
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) 及其 Pose Landmarker Lite 模型（`android/app/src/main/assets/pose_landmarker_lite.task`），Apache-2.0
