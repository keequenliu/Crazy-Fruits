# 架构

```text
摄像头 ─Camera2→ YuvConverter ─位图→ PoseEngine ─MotionFrame→ GameBridge
                       （安卓外壳，单独一个后台线程）              │ evaluateJavascript
                                                                 ▼
PlayerTracker → GestureEngine（每人一个）：坐标映射 → 平滑 → 挥动判定 → 切割线 → GameSession：碰撞、计分 → GameScene：画面、音效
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
| 采集和识别固有的几十毫秒延迟 | 挥动时按当前速度往前推算一小段刀路；只切水果，不会因此误切炸弹 | `HandTracker.lead` |
| 两个人的识别结果顺序不固定 | 按肩膀位置把每个人固定到左右两个玩家位，各自独立识别手势 | `PlayerTracker` |
| 不知道 GPU 是否更快、是否可靠 | 先用 CPU；看到人后两边跑同样的画面比较，GPU 快 10% 以上且结果一致才用；出错或崩溃后换回 CPU | `PoseRunner`、`DelegateBenchmark` |
| 用手选菜单容易误选 | 停留一秒才按下；打开页面时手已在按钮上则要先移开 | `DwellSelector` |
| 识别慢造成延迟积压 | 采集只保留最新一帧，识别没跑完就丢弃旧帧 | `MotionPipeline` |
| 摄像头朝向报告不可靠 | 枚举全部摄像头，前置、外接、后置都接受；镜像和旋转可手动调整 | `CameraCatalog`、设置页 |
| 摄像头断开、被占用、不出画面 | 自动重试并依次换摄像头；重新可用时自动恢复；仍失败则在屏幕上显示原因 | `MotionPipeline` |

## 局域网

代码在 `android/app/src/main/java/com/crazyfruits/tv/lan/`，手机页面在 `android/app/src/main/assets/lan/index.html`。

- 默认关闭。打开后电视在 8686 端口提供 HTTP 服务，只在游戏显示时运行；关闭或出错都不影响游戏。
- 除页面本身外，所有接口都要 6 位访问码；连续输错 10 次锁一分钟；关掉再打开会换新码。
- 只传成绩、识别状态和游戏设置。识别用的画面从不交给网络部分。
- 两台电视只需在一台的手机页面里填写另一台的地址和访问码。之后每局结束自动双向同步，靠每条成绩的唯一编号去重。只接受内网地址。
- 游戏网页本身禁止联网，联网只由外壳完成。
- 没有用 WebSocket：手机页面每 3 秒取一次状态已经够用。

图形和声音都由 `tools/` 里的程序预先生成，放在 `game/assets/`，来源见[素材来源](../credits.md)。`textures.ts` 只画汁液、光晕、按钮等小图；`AudioManager.ts` 播放音效，`MusicPlayer.ts` 播放背景音乐，两者共用一个音频上下文。背景和曲目登记在 `shared/config/themes.ts`。
