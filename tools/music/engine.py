"""配乐引擎：音符 → FluidSynth 分轨采样 + 自制合成器 → 混音 → 无缝循环。"""
import re, subprocess, tempfile, os
import numpy as np
import mido
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
SF = os.environ.get('SOUNDFONT', '/usr/share/sounds/sf3/MuseScore_General.sf3')
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
rng = np.random.default_rng(7)


def pitch(name):
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    return NOTE[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1)


def mel(text, start=0.0, vel=96, tr=0):
    """'A4/1 C5/.5 r/.5 ~D5/2 !E5/1'：音名/拍数；~ 滑入，! 前面加装饰音，+ 连接和弦音；> 重音。"""
    out, t = [], start
    for tok in text.replace('|', ' ').split():
        name, dur = tok.rsplit('/', 1)
        d = float(dur)
        if name != 'r':
            v = vel
            slide = orn = False
            while name[0] in '~!>':
                slide |= name[0] == '~'
                orn |= name[0] == '!'
                v += 14 if name[0] == '>' else 0
                name = name[1:]
            for p in name.split('+'):
                out.append(dict(t=t, d=d, p=pitch(p) + tr, v=min(127, v), slide=slide, orn=orn))
        t += d
    return out


def beats(text):
    return sum(float(x.rsplit('/', 1)[1]) for x in text.replace('|', ' ').split())


def hits(pattern, note, start=0.0, step=0.25, vel=100):
    """鼓点网格：x 普通，X 重，o 轻，. 空。"""
    pattern = pattern.replace(' ', '')
    return [dict(t=start + i * step, d=step * 0.9, p=note, v={'x': vel, 'X': min(127, vel + 20), 'o': int(vel * 0.55)}[c])
            for i, c in enumerate(pattern) if c != '.']


def at(notes, start, tr=0, vel=0):
    return [dict(n, t=n['t'] + start, p=n['p'] + tr, v=max(1, min(127, n['v'] + vel))) for n in notes]


def lp(x, f, o=2):
    return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)


def saw(f, n, phase=0.0):
    """限带锯齿波（PolyBLEP）。"""
    dt = f / SR
    ph = (phase + dt * np.arange(n)) % 1.0
    y = 2 * ph - 1
    a = ph < dt
    t = ph[a] / dt
    y[a] -= t + t - t * t - 1
    b = ph > 1 - dt
    t = (ph[b] - 1) / dt
    y[b] -= t * t + t + t + 1
    return y


def env(n, a, r, hold=1.0):
    e = np.full(n, hold)
    na, nr = min(n, max(1, int(a * SR))), min(n, max(1, int(r * SR)))
    e[:na] *= np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr)
    return e


def reverb_ir(seconds=1.8, bright=6000):
    n = int(seconds * SR)
    ir = rng.standard_normal((n, 2)) * np.exp(-np.linspace(0, 6.9, n))[:, None]
    ir = hp(lp(ir, bright, 1), 250)
    return np.vstack([np.zeros((int(0.018 * SR), 2)), ir]) / np.sqrt((ir ** 2).sum(0))


class Song:
    def __init__(self, bpm, bars, swing=0.0):
        self.bpm, self.beat = bpm, 60 / bpm
        self.length = bars * 4
        self.swing = swing
        self.loop = int(round(self.length * self.beat * SR))
        self.n = self.loop + 4 * SR
        self.dry = np.zeros((self.n, 2))
        self.wet = np.zeros((self.n, 2))
        self.ducked = np.zeros((self.n, 2))
        self.kicks = []
        self.levels = {}

    def time(self, t):
        # 摇摆：反拍十六分音符略微推后。
        if self.swing and abs((t * 4) % 2 - 1) < 0.01:
            t += 0.25 * self.swing
        return t * self.beat

    def add(self, x, gain, pan=0.0, send=0.2, duck=False, name='?'):
        x = x[: self.n]
        if x.ndim == 1:
            x = np.stack([x, x], 1)
        rms = np.sqrt((x[np.abs(x).max(1) > 1e-3] ** 2).mean()) if np.abs(x).max() > 1e-3 else 1
        x = x / rms * 10 ** (gain / 20)
        a = (pan + 1) * np.pi / 4
        x = x * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)
        (self.ducked if duck else self.dry)[: len(x)] += x
        self.wet[: len(x)] += x * send
        self.levels[name] = gain

    # —— 采样乐器 ——
    def inst(self, program, notes, gain, pan=0.0, send=0.2, drums=False, bank=0, vib=0, low=None, high=None,
             duck=False, human=0.006, name=None, drive=0):
        mid = mido.MidiFile(ticks_per_beat=960)
        tr = mido.MidiTrack()
        mid.tracks.append(tr)
        tr.append(mido.MetaMessage('set_tempo', tempo=500000))
        ch = 9 if drums else 0
        ev = [(0, 0, mido.Message('control_change', channel=ch, control=0, value=bank)),
              (0, 1, mido.Message('program_change', channel=ch, program=program)),
              (0, 2, mido.Message('control_change', channel=ch, control=101, value=0)),
              (0, 3, mido.Message('control_change', channel=ch, control=100, value=0)),
              (0, 4, mido.Message('control_change', channel=ch, control=6, value=2)),
              (0, 5, mido.Message('control_change', channel=ch, control=1, value=0))]
        tick = lambda s: max(0, int(s * 1920))
        for n in notes:
            s = self.time(n['t']) + max(0, rng.normal(0, human))
            e = s + max(0.05, n['d'] * self.beat * 0.96)
            v = int(np.clip(n['v'] + rng.normal(0, 4), 1, 127))
            if n.get('orn'):
                ev.append((tick(s), 10, mido.Message('note_on', channel=ch, note=n['p'] + 2, velocity=int(v * 0.8))))
                ev.append((tick(s + 0.055), 9, mido.Message('note_off', channel=ch, note=n['p'] + 2)))
                s += 0.055
            if n.get('slide'):
                for i in range(9):
                    ev.append((tick(s + i * 0.016), 8, mido.Message('pitchwheel', channel=ch, pitch=int(-8192 * (1 - i / 8)))))
            ev.append((tick(s), 10, mido.Message('note_on', channel=ch, note=n['p'], velocity=v)))
            ev.append((tick(e), 9, mido.Message('note_off', channel=ch, note=n['p'])))
            if vib and n['d'] * self.beat > 0.35:
                ev.append((tick(s + 0.18), 11, mido.Message('control_change', channel=ch, control=1, value=vib)))
                ev.append((tick(e), 11, mido.Message('control_change', channel=ch, control=1, value=0)))
        last = 0
        for t, _, m in sorted(ev, key=lambda x: (x[0], x[1])):
            tr.append(m.copy(time=t - last))
            last = t
        with tempfile.TemporaryDirectory() as d:
            mid.save(d + '/a.mid')
            subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.4', '-r', str(SR), '-T', 'raw',
                            '-O', 'float', '-F', d + '/a.raw', SF, d + '/a.mid'], check=True, capture_output=True)
            x = np.fromfile(d + '/a.raw', dtype='<f4').reshape(-1, 2).astype(float)
        if drive:
            x = np.tanh(x / np.abs(x).max() * drive)
        if low:
            x = lp(x, low)
        if high:
            x = hp(x, high)
        self.add(x, gain, pan, send, duck, name or f'p{program}')

    # —— 合成器 ——
    def supersaw(self, notes, gain, cutoff=5000, detune=0.012, voices=5, a=0.005, r=0.08, send=0.25, duck=True, pan=0,
                 name='saw', sweep=None):
        x = np.zeros((self.n, 2))
        for n in notes:
            f = 440 * 2 ** ((n['p'] - 69) / 12)
            i = int(self.time(n['t']) * SR)
            m = int((n['d'] * self.beat + r) * SR)
            m = min(m, self.n - i)
            for k in range(voices):
                off = (k / max(1, voices - 1) - 0.5) * 2 if voices > 1 else 0
                y = saw(f * (1 + detune * off), m, rng.random()) * env(m, a, r) * n['v'] / 127
                g = (off * 0.7 + 1) * np.pi / 4
                x[i:i + m] += y[:, None] * [np.cos(g), np.sin(g)]
        if sweep:
            # 分段滤波扫频，做出由暗到亮的推进感。
            (b0, f0), (b1, f1) = sweep
            i0, i1 = int(b0 * self.beat * SR), int(b1 * self.beat * SR)
            dark, bright = lp(x, f0), lp(x, f1)
            w = np.clip((np.arange(self.n) - i0) / (i1 - i0), 0, 1)[:, None] ** 2
            x = dark * (1 - w) + bright * w
        else:
            x = lp(x, cutoff)
        self.add(hp(x, 120), gain, pan, send, duck, name)

    def bass(self, notes, gain, cutoff=700, drive=2.0, duck=True, name='bass', pluck=True):
        x = np.zeros(self.n)
        for n in notes:
            f = 440 * 2 ** ((n['p'] - 69) / 12)
            i = int(self.time(n['t']) * SR)
            m = min(int((n['d'] * self.beat + 0.03) * SR), self.n - i)
            t = np.arange(m) / SR
            y = 0.8 * np.sin(2 * np.pi * f * t) + 0.5 * saw(f, m) * (np.exp(-t * 7) if pluck else 1)
            x[i:i + m] += y * env(m, 0.004, 0.03) * n['v'] / 127
        self.add(np.tanh(lp(x, cutoff) * drive), gain, 0, 0.0, duck, name)

    def kick(self, times, gain, name='kick', deep=48):
        t = np.arange(int(0.32 * SR)) / SR
        one = np.sin(2 * np.pi * (deep * t + 9 * (1 - np.exp(-t * 32)) * 0.32)) * np.exp(-t * 9)
        one[:200] += rng.standard_normal(200) * np.linspace(0.5, 0, 200)
        self.kicks += list(times)
        self._place(np.tanh(one * 1.8), times, gain, 0, 0, name)

    def clap(self, times, gain, name='clap', vel=None):
        t = np.arange(int(0.25 * SR)) / SR
        e = np.exp(-t * 22) + sum(np.where(t > d, np.exp(-(t - d) * 160), 0) for d in (0, 0.011, 0.022))
        self._place(hp(lp(rng.standard_normal(len(t)) * e, 7500), 900), times, gain, 0, 0.35, name, vel)

    def hat(self, times, gain, open_=False, name='hat', vel=None):
        t = np.arange(int((0.28 if open_ else 0.06) * SR)) / SR
        self._place(hp(rng.standard_normal(len(t)) * np.exp(-t * (14 if open_ else 75)), 7500, 4), times, gain, 0.2, 0.05, name, vel)

    def gong(self, times, gain, base=310, fall=-0.12, dur=2.2, pan=0, name='gong', vel=None):
        """京剧锣：非谐波泛音，大锣音高下滑（fall<0），小锣上滑。"""
        t = np.arange(int(dur * SR)) / SR
        glide = 1 + fall * (1 - np.exp(-t * 6))
        ph = 2 * np.pi * np.cumsum(base * glide) / SR
        y = sum(a * np.sin(ph * k + p) * np.exp(-t * d) for k, a, d, p in
                [(1, 1, 2.2, 0), (1.51, .7, 3, 1), (2.03, .6, 3.6, 2), (2.74, .5, 5, .4), (3.76, .4, 7, 1.3), (5.2, .3, 10, .2), (6.9, .2, 14, 2.2)])
        y += hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 18) * 0.7
        self._place(y, times, gain, pan, 0.5, name, vel)

    def riser(self, start, dur, gain, name='riser'):
        m = int(dur * self.beat * SR)
        x = np.zeros((self.n, 2))
        noise = rng.standard_normal((m, 2))
        w = np.linspace(0, 1, m)[:, None]
        i = int(start * self.beat * SR)
        x[i:i + m] = (lp(noise, 1200) * (1 - w) + hp(noise, 2500) * w) * w ** 2
        self.add(x, gain, 0, 0.3, False, name)

    def crash(self, times, gain, name='crash'):
        t = np.arange(int(1.8 * SR)) / SR
        y = hp(rng.standard_normal(len(t)), 4500) * np.exp(-t * 2.8) * env(len(t), 0.001, 0.2)
        self._place(y, times, gain, 0, 0.3, name)

    def _place(self, one, times, gain, pan, send, name, vel=None):
        x = np.zeros(self.n + len(one))
        for k, b in enumerate(times):
            i = int(self.time(b) * SR)
            x[i:i + len(one)] += one * (vel[k % len(vel)] if vel else 1)
        self.add(x[: self.n], gain, pan, send, False, name)

    # —— 混音 ——
    def render(self, duck_depth=0.65, room=1.8, wet=-9):
        if self.kicks:
            g = np.ones(self.n)
            m = int(min(0.24, self.beat * 0.9) * SR)
            shape = 1 - duck_depth * (1 - np.linspace(0, 1, m) ** 1.4)
            for b in self.kicks:
                i = int(self.time(b) * SR)
                g[i:i + m] = np.minimum(g[i:i + m], shape[: max(0, self.n - i)])
            self.ducked *= g[:, None]
        ir = reverb_ir(room)
        wetsig = np.stack([fftconvolve(self.wet[:, c], ir[:, c])[: self.n] for c in (0, 1)], 1)
        x = self.dry + self.ducked + wetsig * 10 ** ((wet + 6) / 20)
        # 尾音折回开头，循环处听不出接缝。
        tail = x[self.loop:]
        x = x[: self.loop].copy()
        x[: len(tail)] += tail
        # 先接一小段结尾再滤波，避免循环点的滤波瞬态。
        pre = SR // 2
        x = np.vstack([x[-pre:], x])
        # 电视喇叭小：收一点低频，提亮高频。
        x = hp(x - 0.35 * lp(x, 110, 1) + 0.45 * hp(x, 3200, 1), 32)[pre:]
        x /= np.sqrt((x ** 2).mean()) * 10 ** (15 / 20)
        for _ in range(2):
            x = np.tanh(x * 1.1) / 1.1
        return x / np.abs(x).max() * 0.74
