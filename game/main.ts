import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../shared/config/game';
import { TITLE_FONT_FILE } from './assets/files';
import { BackgroundScene } from './scenes/BackgroundScene';
import { BootScene } from './scenes/BootScene';
import { CalibrationScene } from './scenes/CalibrationScene';
import { GameScene } from './scenes/GameScene';
import { HelpScene } from './scenes/HelpScene';
import { HistoryScene } from './scenes/HistoryScene';
import { MenuScene } from './scenes/MenuScene';
import { AchievementsScene } from './scenes/AchievementsScene';
import { ModeScene } from './scenes/ModeScene';
import { NetworkScene } from './scenes/NetworkScene';
import { ResultScene } from './scenes/ResultScene';
import { SettingsScene } from './scenes/SettingsScene';
import { Services } from './services';

/** 数字仍用系统字体：这款字体的 0 容易看成 D。标题字体要在画第一行字之前就绪；加载不了就用系统字体。 */
async function loadTitleFont(): Promise<void> {
  try {
    document.fonts.add(await new FontFace('ZCOOL KuaiLe', `url(${TITLE_FONT_FILE})`, { unicodeRange: 'U+20-2F, U+3A-10FFFF' }).load());
  } catch (e) {
    console.warn('标题字体加载失败', e);
  }
}

async function start(): Promise<void> {
  const [services] = await Promise.all([Services.create(), loadTitleFont()]);
  const scale = services.settings.renderScale;
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_WIDTH * scale,
    height: GAME_HEIGHT * scale,
    backgroundColor: '#1c0b04',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    banner: false,
    callbacks: { preBoot: (g) => g.registry.set('services', services) },
    scene: [BootScene, MenuScene, ModeScene, CalibrationScene, GameScene, ResultScene, HistoryScene, SettingsScene, BackgroundScene, NetworkScene, HelpScene, AchievementsScene],
  });
  // 供自动化测试和现场排查使用。
  Object.assign(window, { __game: game, __services: services });
}

void start();
