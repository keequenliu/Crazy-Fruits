# 素材来源与许可

所有素材都打包在应用里，不联网也能用。

## 背景音乐（7 首）

全部是为本项目新写的曲子，没有改编或引用已有歌曲，也没有使用他人录音。谱子在 `tools/music/songs.py`，由 `tools/music/build.py` 生成 `game/assets/music/*.ogg`。

| 曲名 | 文件 | 风格 | 用在哪里 |
|---|---|---|---|
| 水果市集 | `fruit-market` | 轻快 | 首页和菜单 |
| 果汁冲刺 | `juice-rush` | 运动 | 对局 |
| 热力全开 | `full-heat` | 运动 | 对局 |
| 极速闪切 | `field-sprint` | 运动 | 对局 |
| 山门晨练 | `mountain-gate` | 功夫 | 对局 |
| 醉步 | `drunken-step` | 功夫 | 对局 |
| 擂台争锋 | `arena-showdown` | 功夫 | 对局 |

乐器声音来自音色库 [MuseScore_General](https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/)（MIT，作者 Frank Wen、Michael Cowgill、S. Christian Collins，其中部分音色为公有领域或 CC0），以及 `tools/music/engine.py` 自带的合成器。音色库文件不在仓库和安装包里。

## 音效（17 个）

由 `tools/music/sfx.py` 合成，没有使用录音。

## 水果、炸弹、背景、图标

由 `tools/art/` 里的程序渲染生成，没有使用照片、图库或其他游戏的素材。

| 内容 | 程序 | 输出 |
|---|---|---|
| 水果和炸弹 | `fruits.glsl`、`render.mjs` | `game/assets/art/` |
| 背景 | `backgrounds.glsl`、`backgrounds.mjs` | `game/assets/backgrounds/`（`thumbs/` 是缩小图） |
| 应用图标和电视横幅 | `icons.mjs` | `android/app/src/main/res/drawable-*` |

## 字体

标题字体是[站酷快乐体 ZCOOL KuaiLe](https://github.com/googlefonts/zcool-kuaile)，SIL Open Font License 1.1，许可全文在 `game/assets/fonts/zcool-kuaile-LICENSE.txt`。

## 重新生成

```bash
# 音乐和音效：Ubuntu，Python 3
sudo apt install fluidsynth musescore-general-soundfont
pip install numpy scipy mido
python3 tools/music/build.py
python3 tools/music/sfx.py

# 图片：需要 Playwright 和 Chromium
node tools/art/render.mjs
node tools/art/backgrounds.mjs
node tools/art/icons.mjs
```
