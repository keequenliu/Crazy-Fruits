# 外壳与游戏的接口

类型定义以 `shared/types/motion.ts` 和 `shared/interfaces/platform.ts` 为准。

## 外壳 → 游戏：`window.CrazyFruitsWeb`

| 方法 | 说明 |
|---|---|
| `onPose(frames)` | 每识别一帧调用一次，数组里每人一项，顺序不限；没检测到人传空数组 |
| `onCameraStatus({state, detail})` | 摄像头状态变化；`detail` 会显示给玩家 |
| `onKey(key)` | 遥控器按键：`up` `down` `left` `right` `ok` `back` |
| `onSettings(changes)` | 手机页面改了设置，只含改动的项；由游戏校验和保存 |
| `onLifecycle(state)` | 应用切到后台 `pause`、回到前台 `resume` |

`frames` 中一项的示例：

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
| `startCamera(players)` / `stopCamera()` | 打开（必要时申请权限）/ 释放摄像头；`players` 为最多识别的人数，1 或 2 |
| `loadSettings()` / `saveSettings(json)` | 设置，字段见 `Settings` |
| `saveResult(json)` / `topResults(limit, mode, players)` / `stats(mode, players)` | 成绩；排行榜含其他电视同步来的，统计只算本机，字段见 `GameResult`、`GameStats` |
| `lanState()` / `setLanEnabled(on)` / `syncNow()` / `forgetPeer()` | 局域网状态（`LanState`）、开关、立即同步、取消配对 |
| `openDiagnostics()` / `exitApp()` | 打开检测页 / 退出 |

## 局域网 HTTP 接口

地址为 `http://电视地址:8686`，除 `GET /` 外都要请求头 `X-Code: 访问码`。出错时返回 `{"error": "原因"}`。

| 接口 | 说明 |
|---|---|
| `GET /` | 手机页面 |
| `GET /api/status` | 版本、摄像头状态、识别耗时和帧数、局域网状态 |
| `GET /api/results` | `{results}`，全部成绩 |
| `GET` / `PUT /api/settings` | 读取 / 修改游戏设置 |
| `POST /api/sync` | 发送 `{device, results}`，返回合并后的 `{device, results}` |
| `POST /api/pair` | 发送另一台电视的 `{address, code}`，同步一次，成功后保存配对 |
