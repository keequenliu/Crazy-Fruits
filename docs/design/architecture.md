# 架构

```text
摄像头 ─Camera2→ YuvConverter ─位图→ PoseEngine ─MotionFrame→ GameBridge
                       （安卓外壳，单独一个后台线程）              │ evaluateJavascript
                                                                 ▼
GestureEngine：坐标映射 → 平滑 → 挥动判定 → 切割线 → GameSession：碰撞、计分 → GameScene：画面、音效
                       （网页，Phaser 4）
```

## 与设计文档 V1.2 的差异

文档中的原生层是 ArkTS + Camera Kit。目标电视实际是 Vision 智慧屏 4，系统版本 4.3（文档写的是 4 SE、6.x/7.x）。华为支持文档说明 HarmonyOS 4.x 的智慧屏不能升级到 5 及以上，因此按 HarmonyOS 5+ SDK 构建的 ArkTS 应用应该装不上；而 4.x 可以安装安卓安装包。首期外壳因此用安卓实现，放在 `android/`，文档里的 `entry/` 没有建。以后换到 5 以上的机型只需替换外壳，见下文。

## 分层

- **外壳与游戏只通过两个接口通信**，定义在 `shared/interfaces/platform.ts`。以后给 HarmonyOS 5+ 的机型做 ArkTS 外壳，实现同样的接口即可，游戏代码不用改。
- **手势识别不依赖摄像头和引擎**（`game/gesture/`）。输入是 `MotionFrame`，输出是画布坐标的切割线。
- **规则不依赖渲染**（`game/core/GameSession.ts`）。场景只负责把规则产生的事件画出来，所以规则能直接用自动测试覆盖。

## 几个关键处理

| 问题 | 做法 | 位置 |
|---|---|---|
| 站得远近、偏左偏右 | 控制区域以肩膀中点为基准、以肩宽为单位，缓慢跟随玩家 | `CoordinateMapper` |
| 电视算力弱，识别可能只有约 10 FPS | 挥动判定按时间而非帧数计算；切割线检测的是两帧之间的整段路径；水果按识别延迟回溯最多 120 毫秒 | `HandTracker`、`GameSession` |
| 快速挥手时手腕模糊、丢一两帧 | 260 毫秒内的空档直接连线 | `HandTracker` |
| 双手交叉时模型把左右标反 | 比较两种分配的总路程，保持每条轨迹连续 | `GestureEngine` |
| 识别慢造成延迟积压 | 采集只保留最新一帧，识别没跑完就丢弃旧帧 | `MotionPipeline` |
| 摄像头朝向报告不可靠 | 枚举全部摄像头，前置、外接、后置都接受；镜像和旋转可手动调整 | `CameraCatalog`、设置页 |
| 摄像头断开、被占用、不出画面 | 自动重试并依次换摄像头；重新可用时自动恢复；仍失败则在屏幕上显示原因 | `MotionPipeline` |

所有图形和音效都由代码生成（`game/assets/textures.ts`、`game/managers/AudioManager.ts`），没有外部素材。
