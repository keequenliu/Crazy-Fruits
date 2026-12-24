import { SFX } from '../assets/files';

/** 五声音阶的半音数：连击越高音越高，怎么叠都和谐。 */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const WHOOSH_GAP_MS = 170;

export interface PlayOptions {
  gain?: number;
  rate?: number;
  delay?: number;
}

/** 音效播放，以及音效和音乐共用的 AudioContext。 */
export class AudioManager {
  enabled = true;
  readonly ctx = new AudioContext();
  private readonly out = this.ctx.createGain();
  private readonly buffers = new Map<string, AudioBuffer>();
  private lastWhoosh = -Infinity;

  constructor() {
    // 四只手同时切时声音会叠加，压一下避免爆音。
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    this.out.connect(limiter).connect(this.ctx.destination);
    // 浏览器要求用户操作后才能出声；电视应用里没有这个限制。
    const wake = () => void this.ctx.resume();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    for (const [name, url] of Object.entries(SFX)) void this.load(name, url);
  }

  slice(combo: number): void {
    this.play(`splat-${1 + Math.floor(Math.random() * 3)}`, { rate: 0.92 + Math.random() * 0.2 });
    if (combo >= 3) {
      const step = SCALE[Math.min(combo - 3, SCALE.length - 1)];
      this.play('combo', { rate: Math.pow(2, step / 12), gain: 0.8, delay: 0.03 });
    }
  }

  whoosh(): void {
    const now = performance.now();
    if (now - this.lastWhoosh < WHOOSH_GAP_MS) return;
    this.lastWhoosh = now;
    this.play(`whoosh-${1 + Math.floor(Math.random() * 3)}`, { rate: 0.9 + Math.random() * 0.25, gain: 0.8 });
  }

  bomb = () => this.play('bomb');
  miss = () => this.play('miss');
  move = () => this.play('move');
  confirm = () => this.play('confirm');
  tick = () => this.play('tick');
  go = () => this.play('go');
  over = () => this.play('over');
  fanfare = () => this.play('fanfare');
  bonus = () => this.play('bonus');
  freeze = () => this.play('freeze');

  suspend(): void {
    void this.ctx.suspend();
  }

  resume(): void {
    void this.ctx.resume();
  }

  private async load(name: string, url: string): Promise<void> {
    try {
      this.buffers.set(name, await decode(this.ctx, url));
    } catch (e) {
      // 缺一个音效不影响玩。
      console.warn(`音效 ${name} 加载失败`, e);
    }
  }

  private play(name: string, { gain = 1, rate = 1, delay = 0 }: PlayOptions = {}): void {
    const buffer = this.buffers.get(name);
    // 未恢复时直接跳过，免得声音堆积。
    if (!this.enabled || !buffer || this.ctx.state !== 'running') return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.out);
    src.start(this.ctx.currentTime + delay);
  }
}

export async function decode(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  const response = await fetch(url);
  return ctx.decodeAudioData(await response.arrayBuffer());
}
