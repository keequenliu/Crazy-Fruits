# 疯狂的水果 Crazy Fruits

面向华为智慧屏的双手体感切水果游戏：站在电视前挥动双手切开水果，躲开炸弹。摄像头画面只在本机识别，不会离开电视。

- **三种模式**：经典模式、限时挑战、水果狂欢，都支持单人和双人。
- **特殊水果**：加时间、冰冻、水果雨、双倍得分；限时模式最后有可以连切的巨型南瓜。
- **18 种水果**：包括蓝莓、蔓越莓、康科德葡萄、泡泡果、车厘子、加州牛油果等美国特色水果。
- **6 张背景、7 首原创音乐**：背景随时换；对局音乐有运动和中国功夫两种风格，都打包在应用里。
- **不用遥控器也能玩**：手停在按钮上一秒就能选菜单。
- **成就和刀光**：完成成就解锁新的刀光。
- **局域网（默认关闭）**：手机扫码看成绩、看状态、改设置；两台电视互相同步成绩。

首期目标设备是华为 Vision 智慧屏 4（系统 4.3）。**尚未在真实电视上验证**，第三方应用能否使用这台电视的摄像头仍是最大的未知数，请先按[安装与检测](docs/deployment/install.md)运行摄像头检测。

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
| `tools/` | 生成图片、音乐和音效的程序 |
| `tests/` | 手势、规则、校准、菜单、选曲的自动测试 |
| `docs/` | [架构](docs/design/architecture.md)、[接口](docs/api/motion-protocol.md)、[安装与检测](docs/deployment/install.md)、[素材来源](docs/credits.md)、[待确认问题](docs/open-questions.md) |

常用命令：`npm test`、`npm run typecheck`、`npm run build`。

手感和规则的参数都在 `shared/config/`：`gesture.ts` 管挥动判定和控制区域，`game.ts` 管模式、水果、难度和计分，`achievements.ts` 和 `blades.ts` 管成就和刀光，`themes.ts` 管背景和曲目。

## 第三方组件

- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)，MIT
- [站酷快乐体](https://github.com/googlefonts/zcool-kuaile)，SIL OFL 1.1；图片、音乐、音效的来源见[素材来源](docs/credits.md)
- [Phaser](https://phaser.io)，MIT
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) 及其 Pose Landmarker Lite 模型（`android/app/src/main/assets/pose_landmarker_lite.task`），Apache-2.0
