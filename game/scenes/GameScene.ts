import Phaser from 'phaser';
import { ACHIEVEMENTS, isDone, readProgress } from '../../shared/config/achievements';
import { GAME_HEIGHT, GAME_WIDTH, MODES, RULES, SPECIALS } from '../../shared/config/game';
import type { GameMode, ResultGroup } from '../../shared/types/game';
import { HANDS, type HandId } from '../../shared/types/motion';
import { GameSession, type GameEvent, type Target } from '../core/GameSession';
import { backgroundSpec } from '../effects/Backdrop';
import { juiceOf } from '../effects/SliceEffects';
import { DebugOverlay } from '../objects/DebugOverlay';
import { HAND_COLOR, HandCursors } from '../objects/HandCursors';
import { PlayerShadow } from '../objects/PlayerShadow';
import type { RemoteKey } from '../platform/keys';
import { BaseScene, CENTER_X, CENTER_Y } from './BaseScene';
import type { ResultData } from './ResultScene';

type Phase = 'countdown' | 'playing' | 'paused' | 'lost' | 'over';

const COUNTDOWN_STEP_MS = 700;
/** 多久看不到玩家就自动暂停。 */
const LOST_MS = 1500;
const MAX_STEP_MS = 50;
const OVER_HOLD_MS = 1500;
const SPECIAL_KEYS: ReadonlySet<string> = new Set(Object.keys(SPECIALS));

export class GameScene extends BaseScene {
  protected override readonly mood = 'game';
  private mode: GameMode = 'classic';
  private session!: GameSession;
  private timerText: Phaser.GameObjects.Text | null = null;
  private phase: Phase = 'countdown';
  private countdownMs = 0;
  private countdownShown = 0;
  private overMs = 0;
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  private hearts: Phaser.GameObjects.Image[] = [];
  private cursors!: HandCursors;
  private shadow!: PlayerShadow;
  private effectText!: Phaser.GameObjects.Text;
  private versusText: Phaser.GameObjects.Text | null = null;
  private frost!: Phaser.GameObjects.Rectangle;
  private debug: DebugOverlay | null = null;
  private scoreText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private bigText!: Phaser.GameObjects.Text;
  private handText: Record<HandId, Phaser.GameObjects.Text>[] = [];
  private overlay: Phaser.GameObjects.GameObject[] = [];
  /** 平面墙背景上，水果投下的影子。 */
  private shadows = new Map<number, Phaser.GameObjects.Image>();
  private halos = new Map<number, Phaser.GameObjects.Image>();
  private multiText: Phaser.GameObjects.Text | null = null;
  private fuse!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super('Game');
  }

  create(data: { mode: GameMode }): void {
    this.setup();
    this.mode = data.mode;
    const { settings, storage, input, gesture } = this.services;
    this.session = new GameSession(this.mode, settings.difficulty);
    this.sprites = new Map();
    this.shadows = new Map();
    this.halos = new Map();
    this.multiText = null;
    this.overlay = [];
    gesture.takeSlashes();

    // 引信火花，跟着每个炸弹走。
    this.fuse = this.add
      .particles(0, 0, 'glow', {
        speed: { min: 40, max: 190 },
        scale: { start: 0.17 / this.renderScale, end: 0 },
        lifespan: { min: 120, max: 340 },
        tint: [0xfff3b0, 0xffb52e, 0xff6a1f],
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      })
      .setDepth(11);

    this.text(60, 58, '得分', 34, { color: '#fff1d6' }).setOrigin(0, 0.5).setDepth(60);
    this.scoreText = this.title(56, 126, '0', 92, '#ffffff').setOrigin(0, 0.5).setDepth(60);
    this.text(60, 200, `最高 ${storage.stats(this.group).bestScore}`, 30, { color: '#ffe9a8' }).setOrigin(0, 0.5).setDepth(60);
    this.timerText = this.session.timer
      ? this.title(GAME_WIDTH - 60, 100, '', 100, '#ffffff').setOrigin(1, 0.5).setDepth(60)
      : null;
    this.hearts = Array.from({ length: this.session.lives?.max ?? 0 }, (_, i) =>
      this.image(GAME_WIDTH - 80 - i * 74, 80, 'heart').setDepth(60),
    );
    this.text(60, 245, MODES[this.mode].label, 30, { color: '#fff1d6' }).setOrigin(0, 0.5).setDepth(60);
    this.comboText = this.title(CENTER_X, 120, '', 84).setDepth(60);
    this.bigText = this.title(CENTER_X, CENTER_Y, '', 260).setDepth(80);
    this.text(GAME_WIDTH - 60, GAME_HEIGHT - 50, '按“返回”暂停', 30, { color: '#fff1d6' })
      .setOrigin(1, 0.5)
      .setDepth(60);
    const status = (x: number) => this.text(x, GAME_HEIGHT - 50, '', 32).setOrigin(0, 0.5).setDepth(60);
    this.handText = gesture.players.map((_, i) => ({ left: status(60 + i * 560), right: status(310 + i * 560) }));
    this.effectText = this.title(CENTER_X, 215, '', 46, '#b9f1ff').setDepth(60);
    this.versusText = gesture.count === 2 ? this.text(CENTER_X, 40, '', 36, { fontStyle: 'bold' }).setDepth(60) : null;
    this.frost = this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x7fd8ff, 0.16).setDepth(2).setVisible(false);
    this.shadow = new PlayerShadow(this, this.services);
    this.cursors = new HandCursors(this, this.services);
    this.debug = settings.debug ? new DebugOverlay(this, this.services, this.text(0, 0, '', 26)) : null;

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => input.pointer({ x: p.worldX, y: p.worldY }));
    this.services.onBackground = () => this.pause();
    this.services.music.onTrack = (track) => this.showTrack(track.name);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (this.services.music.onTrack = null));
    this.startCountdown();
  }

  override update(_time: number, delta: number): void {
    const now = performance.now();
    const { gesture, input } = this.services;
    gesture.tick(now);
    const slashes = gesture.takeSlashes();
    if (slashes.length > 0 && this.phase === 'playing') this.services.audio.whoosh();

    if (this.phase === 'countdown') this.stepCountdown(delta);
    if (this.phase === 'playing') {
      const dt = Math.min(delta, MAX_STEP_MS);
      this.handle(this.session.update(dt));
      this.handle(this.session.slash(slashes));
      this.refreshCombo();
      this.refreshTimer();
      this.refreshEffects();
      if (!this.session.over && !input.playersReady(now, LOST_MS, 1)) this.showLost();
    } else if (this.phase === 'lost' && input.playersReady(now, 300, 1)) {
      this.resumePlay();
    } else if (this.phase === 'over') {
      this.overMs += delta;
      if (this.overMs >= OVER_HOLD_MS) this.finish();
    }

    this.moveSprites(now);
    this.shadow.update(now);
    this.cursors.update(now, delta);
    if (this.phase === 'paused') this.selectByHand(this.cursors, now);
    this.refreshHands();
    this.debug?.update(now);
  }

  protected override onKey(key: RemoteKey): void {
    if (this.phase === 'paused' || this.phase === 'lost') {
      if (key === 'back') this.scene.start('Menu');
      else super.onKey(key);
      return;
    }
    if (key === 'back' || key === 'ok') this.pause();
    else this.services.input.remoteSlash(key);
  }

  private get group(): ResultGroup {
    return { mode: this.mode, players: this.services.gesture.count };
  }

  // —— 流程 ——

  private startCountdown(): void {
    this.phase = 'countdown';
    this.countdownMs = 0;
    this.countdownShown = 0;
  }

  private stepCountdown(delta: number): void {
    this.countdownMs += delta;
    const n = 3 - Math.floor(this.countdownMs / COUNTDOWN_STEP_MS);
    if (n <= 0) {
      this.phase = 'playing';
      this.bigText.setText('');
      this.services.audio.go();
      return;
    }
    if (n === this.countdownShown) return;
    this.countdownShown = n;
    this.services.audio.tick();
    this.bigText.setText(String(n)).setScale(1.5);
    this.tweens.add({ targets: this.bigText, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  private pause(): void {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return;
    this.phase = 'paused';
    this.showOverlay('游戏暂停', '');
  }

  private showLost(): void {
    this.phase = 'lost';
    this.showOverlay('看不到你了', '请回到摄像头前，游戏会自动继续');
  }

  private showOverlay(title: string, hint: string): void {
    this.services.music.duck(true);
    this.bigText.setText('');
    this.overlay = [
      this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x140803, 0.72).setDepth(45),
      this.title(CENTER_X, 330, title, 120).setDepth(50),
      this.text(CENTER_X, 470, hint, 44).setDepth(50),
    ];
    const items: [string, () => void][] = [
      ['继续游戏', () => this.resumePlay()],
      ['重新开始', () => this.scene.restart({ mode: this.mode })],
      ['返回首页', () => this.scene.start('Menu')],
    ];
    items.forEach(([label, onPress], i) =>
      this.button({ x: CENTER_X + (i - 1) * 420, y: 640, width: 380, primary: i === 0, label, onPress }),
    );
  }

  private resumePlay(): void {
    this.services.music.duck(false);
    this.clearButtons();
    this.overlay.forEach((o) => o.destroy());
    this.overlay = [];
    this.startCountdown();
  }

  private finish(): void {
    const { storage } = this.services;
    const previousBest = storage.stats(this.group).bestScore;
    const before = readProgress(storage.stats);
    const result = this.session.result(Date.now(), this.group.players);
    storage.saveResult(result);
    const after = readProgress(storage.stats);
    this.scene.start('Result', {
      result,
      isBest: result.score > previousBest,
      playerScores: this.session.playerScores,
      unlocked: ACHIEVEMENTS.filter((a) => !isDone(a, before) && isDone(a, after)).map((a) => a.name),
    } satisfies ResultData);
  }

  // —— 表现 ——

  private showTrack(name: string): void {
    const label = this.text(CENTER_X, GAME_HEIGHT - 50, `♪ ${name}`, 32, { color: '#ffe9a8', stroke: '#2a1003', strokeThickness: 5 }).setDepth(60).setAlpha(0);
    this.tweens.add({ targets: label, alpha: 1, duration: 400, hold: 3200, yoyo: true, onComplete: () => label.destroy() });
  }

  private handle(events: readonly GameEvent[]): void {
    const { audio } = this.services;
    for (const e of events) {
      switch (e.type) {
        case 'spawn':
          this.addSprite(e.target);
          break;
        case 'slice':
          this.showSlice(e.target, e.angle, e.gained);
          this.scoreText.setText(String(this.session.score.score));
          audio.slice(e.combo);
          if (e.critical) {
            this.floatText(e.target.x, e.target.y + 70, '暴击！', '#ff9b3d');
            this.effects.burst(e.target.x, e.target.y, 0xffc24a);
            audio.bonus();
          }
          break;
        case 'multi':
          // 一刀切得越多数字越大，只留最新的一条，避免叠字。
          this.multiText?.destroy();
          this.multiText = this.floatText(e.target.x, e.target.y + 90, `一刀 ${e.count} 切 +${e.gained}`, '#ffe14d', 72);
          this.scoreText.setText(String(this.session.score.score));
          break;
        case 'special':
          this.announce(SPECIALS[e.special].effect);
          this.effects.burst(CENTER_X, 330, SPECIALS[e.special].juice, 40);
          if (e.special === 'freeze') audio.freeze();
          else audio.bonus();
          break;
        case 'life':
          this.refreshHearts();
          this.announce('补一颗心！');
          audio.bonus();
          break;
        case 'finale':
          this.announce('疯狂切！');
          audio.go();
          break;
        case 'giant':
          this.hitGiant(e.target, e.angle, e.count);
          this.scoreText.setText(String(this.session.score.score));
          audio.slice(e.count);
          break;
        case 'bomb':
          this.dropSprite(e.target);
          this.effects.explode(e.target.x, e.target.y);
          this.floatText(e.target.x, e.target.y, this.session.timer ? `砰！-${RULES.bombPenaltyMs / 1000} 秒` : '砰！', '#ff6b5e');
          this.refreshHearts();
          audio.bomb();
          break;
        case 'miss':
          this.dropSprite(e.target);
          this.floatText(Phaser.Math.Clamp(e.target.x, 100, GAME_WIDTH - 100), GAME_HEIGHT - 130, '漏掉了', '#ff9d8a');
          this.refreshHearts();
          audio.miss();
          break;
        case 'over':
          this.phase = 'over';
          this.overMs = 0;
          this.burstGiant();
          this.bigText.setText(this.session.timer ? '时间到！' : '游戏结束').setFontSize(200).setScale(0.6);
          this.tweens.add({ targets: this.bigText, scale: 1, duration: 420, ease: 'Back.easeOut' });
          audio.over();
          this.services.music.duck(true);
          break;
      }
    }
  }

  private addSprite(t: Target): void {
    this.sprites.set(t.id, this.image(t.x, t.y, t.type).setDepth(10));
    if (backgroundSpec(this.services.background).wall) {
      this.shadows.set(t.id, this.image(t.x, t.y, 'glow').setTint(0x000000).setAlpha(0.5).setDepth(2));
    }
    const glow = t.kind === 'bomb' ? 0xff2a1a : SPECIAL_KEYS.has(t.type) || t.kind === 'giant' ? juiceOf(t.type) : null;
    if (glow !== null) this.halos.set(t.id, this.image(t.x, t.y, 'glow').setTint(glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(9));
  }

  private moveSprites(now: number): void {
    const unit = 1 / this.renderScale;
    for (const t of this.session.targets) {
      this.sprites.get(t.id)?.setPosition(t.x, t.y).setRotation(t.rotation);
      this.shadows.get(t.id)?.setPosition(t.x + 34, t.y + 46).setScale((unit * t.radius * 2.5) / 256);
      const pulse = 0.5 + 0.5 * Math.sin(now / (t.kind === 'bomb' ? 75 : 190));
      this.halos.get(t.id)?.setPosition(t.x, t.y).setScale((unit * t.radius * (3.6 + pulse * 0.5)) / 256).setAlpha(0.45 + pulse * 0.35);
      if (t.kind === 'bomb' && this.phase === 'playing') {
        // 引信头在炸弹贴图正上方。
        const r = t.radius * 1.21;
        this.fuse.emitParticleAt(t.x + Math.sin(t.rotation) * r, t.y - Math.cos(t.rotation) * r, 1);
      }
    }
  }

  private dropSprite(target: Target): void {
    for (const layer of [this.sprites, this.shadows, this.halos]) {
      layer.get(target.id)?.destroy();
      layer.delete(target.id);
    }
  }

  private showSlice(t: Target, angle: number, gained: number | null): void {
    this.dropSprite(t);
    this.effects.slice({ ...t, key: t.type }, angle, t.kind === 'giant');
    if (gained !== null) this.floatText(t.x, t.y - t.radius, `+${gained}`, '#ffffff');
  }

  private floatText(x: number, y: number, content: string, color: string, size = 58): Phaser.GameObjects.Text {
    const label = this.title(x, y, content, size, color).setDepth(30);
    this.tweens.add({ targets: label, y: y - 110, alpha: 0, duration: 850, onComplete: () => label.destroy() });
    return label;
  }

  private refreshHearts(): void {
    this.hearts.forEach((h, i) => h.setTexture(i < (this.session.lives?.lives ?? 0) ? 'heart' : 'heart-empty'));
  }

  private refreshTimer(): void {
    const { timer } = this.session;
    if (!timer || !this.timerText) return;
    const seconds = Math.ceil(timer.remainingMs / 1000);
    const label = String(seconds);
    if (this.timerText.text === label) return;
    this.timerText.setText(label).setColor(seconds <= 10 ? '#ff6b5e' : '#ffffff');
    if (seconds > 0 && seconds <= 5) this.services.audio.tick();
  }

  /** 屏幕中间短暂出现的大字。 */
  private announce(content: string): void {
    const label = this.title(CENTER_X, 330, content, 120).setDepth(70).setScale(0.6);
    this.tweens.add({ targets: label, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: label, alpha: 0, delay: 900, duration: 300, onComplete: () => label.destroy() });
  }

  private hitGiant(t: Target, angle: number, count: number): void {
    const sprite = this.sprites.get(t.id);
    if (sprite) {
      const base = 1 / this.renderScale;
      this.tweens.killTweensOf(sprite);
      sprite.setScale(base * (1.12 + count * 0.004));
      this.tweens.add({ targets: sprite, scale: base * (1 + count * 0.004), duration: 120 });
    }
    const juice = juiceOf(t.type);
    this.effects.spray(t.x + Math.cos(angle) * 60, t.y + Math.sin(angle) * 60, juice, 14);
    this.effects.cut(t.x, t.y, angle, t.radius);
    this.cameras.main.shake(70, 0.004);
    this.comboText.setText(`${count} 刀！`);
  }

  /** 结束时巨型水果爆开。 */
  private burstGiant(): void {
    const giant = this.session.targets.find((t) => t.kind === 'giant');
    if (!giant) return;
    this.dropSprite(giant);
    this.showSlice(giant, 0.3, null);
    this.effects.burst(giant.x, giant.y, 0xffb347, 60);
    this.cameras.main.shake(300, 0.01);
  }

  private refreshEffects(): void {
    const { session } = this;
    const label = [session.frozen ? '冰冻中' : '', session.doubled ? '得分 ×2' : ''].filter(Boolean).join('　');
    if (this.effectText.text !== label) this.effectText.setText(label);
    this.frost.setVisible(session.frozen);
    if (!this.versusText) return;
    const [a, b] = session.playerScores;
    const versus = `左边 ${a}　:　${b} 右边`;
    if (this.versusText.text !== versus) this.versusText.setText(versus);
  }

  private refreshCombo(): void {
    if (this.session.targets.some((t) => t.kind === 'giant')) return;
    const { combo } = this.session.score;
    const label = combo >= 2 ? `${combo} 连击！` : '';
    if (this.comboText.text === label) return;
    this.comboText.setText(label);
    if (!label) return;
    this.comboText.setScale(1.35);
    this.tweens.add({ targets: this.comboText, scale: 1, duration: 180 });
  }

  private refreshHands(): void {
    const { input, gesture } = this.services;
    if (input.mode === 'manual') {
      this.handText[0].left.setText('遥控器 / 鼠标模式').setColor('#fff1d6');
      return;
    }
    gesture.players.forEach((player, i) => {
      for (const h of HANDS) {
        const ok = player.hands[h].position !== null;
        this.handText[i][h]
          .setText(`${ok ? '●' : '○'} ${h === 'left' ? '左手' : '右手'}${ok ? '' : '未识别'}`)
          .setColor(ok ? `#${HAND_COLOR[i][h].toString(16).padStart(6, '0')}` : '#9fb4ba');
      }
    });
  }
}
