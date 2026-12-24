import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../shared/config/game';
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

async function start(): Promise<void> {
  const services = await Services.create();
  const scale = services.settings.renderScale;
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_WIDTH * scale,
    height: GAME_HEIGHT * scale,
    backgroundColor: '#0b3b4a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    banner: false,
    callbacks: { preBoot: (g) => g.registry.set('services', services) },
    scene: [BootScene, MenuScene, ModeScene, CalibrationScene, GameScene, ResultScene, HistoryScene, SettingsScene, NetworkScene, AchievementsScene, HelpScene],
  });
  // 供自动化测试和现场排查使用。
  Object.assign(window, { __game: game, __services: services });
}

void start();
