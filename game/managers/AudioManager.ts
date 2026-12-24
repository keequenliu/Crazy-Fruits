type Wave = OscillatorType;

/** 音效全部实时合成，不需要音频文件。 */
export class AudioManager {
  enabled = true;
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

  slice(combo: number): void {
    this.hiss(0.16, 5200, 900, 0.35);
    this.hiss(0.22, 900, 260, 0.4, 0.03);
    if (combo >= 3) this.tone(440 * Math.pow(2, Math.min(combo, 14) / 12), 0.18, 'triangle', 0.18, 0.02);
  }

  bomb(): void {
    this.hiss(0.7, 1400, 60, 0.9);
    this.tone(110, 0.6, 'sawtooth', 0.35, 0, 30);
  }

  miss(): void {
    this.tone(300, 0.28, 'square', 0.1, 0, 130);
  }

  move(): void {
    this.tone(620, 0.06, 'triangle', 0.12);
  }

  confirm(): void {
    this.tone(660, 0.1, 'triangle', 0.18);
    this.tone(990, 0.16, 'triangle', 0.18, 0.08);
  }

  tick(): void {
    this.tone(520, 0.12, 'square', 0.1);
  }

  go(): void {
    this.tone(1040, 0.35, 'square', 0.12);
  }

  over(): void {
    [523, 440, 349, 262].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.22, i * 0.18));
  }

  fanfare(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.22, i * 0.12));
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  private context(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, len);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    // 浏览器要求用户操作后才能出声，未恢复时直接跳过，免得声音堆积。
    if (this.ctx.state !== 'running') {
      void this.ctx.resume();
      return null;
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: Wave, gain: number, delay = 0, endFreq = freq): void {
    const ctx = this.context();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    osc.connect(this.envelope(ctx, t, dur, gain));
    osc.start(t);
    osc.stop(t + dur);
  }

  private hiss(dur: number, from: number, to: number, gain: number, delay = 0): void {
    const ctx = this.context();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    src.connect(filter).connect(this.envelope(ctx, t, dur, gain));
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur);
  }

  private envelope(ctx: AudioContext, t: number, dur: number, gain: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(ctx.destination);
    return g;
  }
}
