import Phaser from 'phaser';
import { ACHIEVEMENTS, isDone, readProgress } from '../../shared/config/achievements';
import { ALL_FRUITS, GAME_HEIGHT, GAME_WIDTH, MODES, RULES, SPECIALS } from '../../shared/config/game';
import type { GameMode, ResultGroup } from '../../shared/types/game';
import { HANDS, type HandId } from '../../shared/types/motion';
import { GameSession, type GameEvent, type Target } from '../core/GameSession';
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
const JUICE = new Map(ALL_FRUITS.map((f) => [f.key, f.juice]));

export class GameScene extends BaseScene {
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
  private drops!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super('Game');
  }

  create(data: { mode: GameMode }): void {
    this.setup();
    this.mode = data.mode;
    const { settings, storage, input, gesture } = this.services;
    this.session = new GameSession(this.mode, settings.difficulty);
    this.sprites = new Map();
    this.overlay = [];
    gesture.takeSlashes();

    this.drops = this.add
      .particles(0, 0, 'drop', {
        speed: { min: 180, max: 760 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.1 / this.renderScale, end: 0 },
        lifespan: { min: 350, max: 800 },
        gravityY: 1100,
        emitting: false,
      })
      .setDepth(20);

    this.text(60, 58, '得分', 34, { color: '#d8fbff' }).setOrigin(0, 0.5).setDepth(60);
    this.scoreText = this.title(56, 126, '0', 92, '#ffffff').setOrigin(0, 0.5).setDepth(60);
    this.text(60, 200, `最高 ${storage.stats(this.group).bestScore}`, 30, { color: '#ffe9a8' }).setOrigin(0, 0.5).setDepth(60);
    this.timerText = this.session.timer
      ? this.title(GAME_WIDTH - 60, 100, '', 100, '#ffffff').setOrigin(1, 0.5).setDepth(60)
      : null;
    this.hearts = Array.from({ length: this.session.lives?.max ?? 0 }, (_, i) =>
      this.image(GAME_WIDTH - 80 - i * 74, 80, 'heart').setDepth(60),
    );
    this.text(60, 245, MODES[this.mode].label, 30, { color: '#d8fbff' }).setOrigin(0, 0.5).setDepth(60);
    this.comboText = this.title(CENTER_X, 120, '', 84).setDepth(60);
    this.bigText = this.title(CENTER_X, CENTER_Y, '', 260).setDepth(80);
    this.text(GAME_WIDTH - 60, GAME_HEIGHT - 50, '按“返回”暂停', 30, { color: '#d8fbff' })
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
    this.startCountdown();
  }

  override update(_time: number, delta: number): void {
    const now = performance.now();
    const { gesture, input } = this.services;
    gesture.tick(now);
    const slashes = gesture.takeSlashes();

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

    for (const t of this.session.targets) this.sprites.get(t.id)?.setPosition(t.x, t.y).setRotation(t.rotation);
    this.shadow.update(now);
    this.cursors.update(now, delta);
    if (this.phase === 'paused') this.selectByHand(this.cursors, now, delta);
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
    this.bigText.setText('');
    this.overlay = [
      this.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x02161d, 0.72).setDepth(45),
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

  private handle(events: readonly GameEvent[]): void {
    const { audio } = this.services;
    for (const e of events) {
      switch (e.type) {
        case 'spawn':
          this.sprites.set(e.target.id, this.image(e.target.x, e.target.y, e.target.type).setDepth(10));
          break;
        case 'slice':
          this.showSlice(e.target, e.angle, e.gained);
          this.scoreText.setText(String(this.session.score.score));
          audio.slice(e.combo);
          if (e.critical) this.floatText(e.target.x, e.target.y + 70, '暴击！', '#ff9b3d');
          break;
        case 'multi':
          this.floatText(e.target.x, e.target.y + 70, `一刀 ${e.count} 切 +${e.gained}`, '#ffe14d');
          this.scoreText.setText(String(this.session.score.score));
          break;
        case 'special':
          this.announce(SPECIALS[e.special].effect);
          audio.fanfare();
          break;
        case 'life':
          this.refreshHearts();
          this.announce('补一颗心！');
          audio.fanfare();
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
          this.cameras.main.shake(320, 0.014);
          this.cameras.main.flash(260, 255, 90, 60);
          this.drops.setParticleTint(0xff7a2e);
          this.drops.explode(36, e.target.x, e.target.y);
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
          break;
      }
    }
  }

  private dropSprite(target: Target): void {
    this.sprites.get(target.id)?.destroy();
    this.sprites.delete(target.id);
  }

  private showSlice(t: Target, angle: number, gained: number | null): void {
    this.dropSprite(t);
    const juice = JUICE.get(t.type) ?? 0xffffff;
    const splat = this.image(t.x, t.y, 'splat').setTint(juice).setAlpha(0.85).setRotation(angle).setDepth(1);
    splat.setScale((splat.scale * t.radius) / 80);
    this.tweens.add({ targets: splat, alpha: 0, duration: 1400, onComplete: () => splat.destroy() });

    this.drops.setParticleTint(juice);
    this.drops.explode(16, t.x, t.y);

    // 两半沿切线的垂直方向分开，再一起落下。
    for (const side of [-1, 1]) {
      const half = this.image(t.x, t.y, `${t.type}-${side < 0 ? 'top' : 'bottom'}`).setRotation(angle).setDepth(12);
      const nx = -Math.sin(angle) * side;
      const ny = Math.cos(angle) * side;
      const vx = t.vx * 0.5 + nx * 230;
      const vy = Math.min(t.vy * 0.4, 0) + ny * 230 - 120;
      const life = 1.4;
      const pos = { s: 0 };
      this.tweens.add({
        targets: pos,
        s: life,
        duration: life * 1000,
        onUpdate: () => {
          const { s } = pos;
          half.setPosition(t.x + vx * s, t.y + vy * s + 800 * s * s).setRotation(angle + side * 1.8 * s);
        },
        onComplete: () => half.destroy(),
      });
    }
    if (gained !== null) this.floatText(t.x, t.y - t.radius, `+${gained}`, '#ffffff');
  }

  private floatText(x: number, y: number, content: string, color: string): void {
    const label = this.title(x, y, content, 58, color).setDepth(30);
    this.tweens.add({ targets: label, y: y - 110, alpha: 0, duration: 850, onComplete: () => label.destroy() });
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
    this.drops.setParticleTint(JUICE.get(t.type) ?? 0xffffff);
    this.drops.explode(10, t.x + Math.cos(angle) * 60, t.y + Math.sin(angle) * 60);
    this.cameras.main.shake(70, 0.004);
    this.comboText.setText(`${count} 刀！`);
  }

  /** 结束时巨型水果爆开。 */
  private burstGiant(): void {
    const giant = this.session.targets.find((t) => t.kind === 'giant');
    if (!giant) return;
    this.dropSprite(giant);
    this.showSlice(giant, 0.3, null);
    this.drops.explode(60, giant.x, giant.y);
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
      this.handText[0].left.setText('遥控器 / 鼠标模式').setColor('#d8fbff');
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
