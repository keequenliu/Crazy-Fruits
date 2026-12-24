import { TRACKS, type MusicChoice, type TrackSpec } from '../../shared/config/themes';
import { MUSIC } from '../assets/files';
import { decode } from './AudioManager';

const VOLUME = 0.42;
const DUCKED = 0.13;
const FADE_S = 0.7;
/** 对局中一首曲子循环几遍后换下一首。 */
const LOOPS = 2;
const PRELOAD_S = 12;

type Mood = 'menu' | 'game';

interface Playing {
  track: TrackSpec;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** 换曲时刻；首页曲一直循环。 */
  endsAt: number;
}

/** 对局选曲：在所选风格里随机，不连续重复同一首。 */
export function pickTrack(choice: MusicChoice, last: string | null, random: () => number = Math.random): TrackSpec | null {
  const pool = TRACKS.filter((t) => t.style !== 'menu' && (choice === 'mix' || t.style === choice));
  const fresh = pool.filter((t) => t.key !== last);
  const from = fresh.length > 0 ? fresh : pool;
  return from[Math.floor(random() * from.length)] ?? null;
}

/** 背景音乐。整首解码后循环，接缝处没有停顿；同一时刻只保留在用的曲子，控制内存。 */
export class MusicPlayer {
  /** 对局换曲时通知界面显示曲名。 */
  onTrack: ((track: TrackSpec) => void) | null = null;
  private choice: MusicChoice = 'mix';
  private mood: Mood | null = null;
  private current: Playing | null = null;
  private last: string | null = null;
  private readonly master: GainNode;
  /** 每次切换加一，过期的加载结果直接丢弃。 */
  private request = 0;
  private preloading = false;

  constructor(private readonly ctx: AudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = VOLUME;
    this.master.connect(ctx.destination);
    setInterval(() => this.tick(), 1000);
  }

  setChoice(choice: MusicChoice): void {
    if (choice === this.choice) return;
    const wasOff = this.choice === 'off';
    this.choice = choice;
    if (choice === 'off') this.stop();
    else if (this.mood && (wasOff || this.mood === 'game')) this.start(this.mood);
  }

  /** 已经在放首页曲时，切换菜单页面不会重头开始。 */
  play(mood: Mood): void {
    const same = this.mood === mood && mood === 'menu';
    this.mood = mood;
    this.duck(false);
    if (!same) this.start(mood);
  }

  /** 暂停时压低音乐。 */
  duck(on: boolean): void {
    this.master.gain.setTargetAtTime(on ? DUCKED : VOLUME, this.ctx.currentTime, 0.12);
  }

  private start(mood: Mood): void {
    if (this.choice === 'off') return;
    const track = mood === 'menu' ? TRACKS.find((t) => t.style === 'menu') : pickTrack(this.choice, this.last);
    if (track) void this.load(track, mood);
  }

  private async load(track: TrackSpec, mood: Mood, at = 0): Promise<void> {
    const id = ++this.request;
    try {
      const buffer = await decode(this.ctx, MUSIC[track.key]);
      if (id === this.request) this.begin(track, buffer, mood, at);
    } catch (e) {
      console.warn(`音乐 ${track.key} 加载失败`, e);
    } finally {
      this.preloading = false;
    }
  }

  private begin(track: TrackSpec, buffer: AudioBuffer, mood: Mood, at: number): void {
    const start = Math.max(at, this.ctx.currentTime + 0.02);
    this.fadeOut(start);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(1, start + (mood === 'menu' ? FADE_S : 0.05));
    source.connect(gain).connect(this.master);
    source.start(start);
    this.current = { track, source, gain, endsAt: mood === 'menu' ? Infinity : start + buffer.duration * LOOPS };
    if (mood === 'game') {
      this.last = track.key;
      this.onTrack?.(track);
    }
  }

  private tick(): void {
    const c = this.current;
    if (!c || this.preloading || this.mood !== 'game' || c.endsAt - this.ctx.currentTime > PRELOAD_S) return;
    const next = pickTrack(this.choice, this.last);
    if (!next) return;
    this.preloading = true;
    void this.load(next, 'game', c.endsAt);
  }

  private stop(): void {
    this.request++;
    this.fadeOut(this.ctx.currentTime);
  }

  private fadeOut(at: number): void {
    const c = this.current;
    if (!c) return;
    this.current = null;
    c.gain.gain.cancelScheduledValues(at);
    c.gain.gain.setValueAtTime(1, at);
    c.gain.gain.linearRampToValueAtTime(0.0001, at + FADE_S);
    c.source.stop(at + FADE_S + 0.05);
  }
}
