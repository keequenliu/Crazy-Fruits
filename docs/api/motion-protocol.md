# 外壳与游戏的接口

类型定义以 `shared/types/motion.ts` 和 `shared/interfaces/platform.ts` 为准。

## 外壳 → 游戏：`window.CrazyFruitsWeb`

| 方法 | 说明 |
|---|---|
| `onPose(frame)` | 每识别一帧调用一次，没检测到人也要调用（`body` 为 `null`） |
| `onCameraStatus({state, detail})` | 摄像头状态变化；`detail` 会显示给玩家 |
| `onKey(key)` | 遥控器按键：`up` `down` `left` `right` `ok` `back` |
| `onLifecycle(state)` | 应用切到后台 `pause`、回到前台 `resume` |

`frame` 示例：

```json
{
  "timestamp": 123456,
  "aspect": 1.33333,
  "left_wrist_x": 0.68, "left_wrist_y": 0.47, "left_confidence": 0.98,
  "right_wrist_x": 0.23, "right_wrist_y": 0.46, "right_confidence": 0.97,
  "body": {
    "left_shoulder": {"x": 0.50, "y": 0.48, "confidence": 0.99},
    "right_shoulder": {"x": 0.41, "y": 0.49, "confidence": 0.99},
    "left_elbow": {"x": 0.60, "y": 0.48, "confidence": 0.99},
    "right_elbow": {"x": 0.32, "y": 0.47, "confidence": 0.98}
  }
}
```

- 坐标以转正后的画面左上角为原点，按宽高归一化，**不做镜像**；镜像由游戏处理。
- `left` / `right` 是玩家自己的左右手。
- `timestamp` 为毫秒，必须严格递增。
- `state` 取值：`idle` `requesting_permission` `permission_denied` `no_camera` `opening` `streaming` `recovering` `error`。

## 游戏 → 外壳：`window.CrazyFruitsNative`

参数和返回值只有字符串和数字，复杂数据用 JSON 字符串。

| 方法 | 说明 |
|---|---|
| `startCamera()` / `stopCamera()` | 打开（必要时申请权限）/ 释放摄像头 |
| `loadSettings()` / `saveSettings(json)` | 设置，字段见 `Settings` |
| `saveResult(json)` / `topResults(limit)` / `stats()` | 成绩，字段见 `GameResult`、`GameStats` |
| `openDiagnostics()` / `exitApp()` | 打开检测页 / 退出 |
