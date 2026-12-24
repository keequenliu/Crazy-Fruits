"""生成音效：python3 tools/music/sfx.py"""
import subprocess
from pathlib import Path
import numpy as np
from engine import SR, lp, hp, reverb_ir
from scipy.signal import fftconvolve, butter, sosfilt

OUT = Path(__file__).resolve().parents[2] / 'game/assets/sfx'
rng = np.random.default_rng(3)
T = lambda s: np.arange(int(s * SR)) / SR
N = lambda n: rng.standard_normal(n)


def sweep(x, f0, f1, q=0.5, blocks=48):
    """带通扫频。"""
    out = np.zeros(len(x)); z = np.zeros((2, 2)); n = len(x)
    for i in range(blocks):
        a, b = i * n // blocks, (i + 1) * n // blocks
        f = f0 * (f1 / f0) ** (i / blocks)
        sos = butter(2, [f * (1 - q * .6), min(SR * .48, f * (1 + q))], 'band', fs=SR, output='sos')
        out[a:b], z = sosfilt(sos, x[a:b], zi=z)
    return out


def bell(f, dur, partials=((1, 1, 4), (2.0, .5, 6), (3.01, .3, 9), (4.2, .15, 14)), a=.002):
    t = T(dur)
    return sum(g * np.sin(2 * np.pi * f * k * t) * np.exp(-t * d) for k, g, d in partials) * np.minimum(1, t / a)


def place(parts, dur):
    x = np.zeros(int(dur * SR))
    for at, y in parts:
        i = int(at * SR); y = y[: len(x) - i]; x[i:i + len(y)] += y
    return x


def room(x, amount=.25, sec=.9):
    ir = reverb_ir(sec, 7000)[:, 0]
    x = np.concatenate([x, np.zeros(int(sec * .6 * SR))])
    return x + amount * fftconvolve(x, ir)[: len(x)]


def whoosh(k):
    d = .22 + .05 * k; t = np.linspace(0, 1, int(d * SR))
    x = sweep(N(len(t)), 900 + 200 * k, 3800 - 500 * k, .7) * np.sin(np.pi * t ** .7) ** 2
    ring = bell(2900 + 330 * k, d, ((1, .05, 14), (1.48, .04, 17), (2.1, .03, 20)))
    return x + ring[: len(x)]


def splat(k):
    """刀锋切入 + 汁水溅开。"""
    cut = hp(N(int(.05 * SR)), 3500) * np.exp(-T(.05) * 90) * .8
    t = T(.16); thud = np.sin(2 * np.pi * (150 - 25 * k) * t * np.exp(-t * 5)) * np.exp(-t * 26) * 1.1
    squish = sweep(N(int(.24 * SR)), 2600 - 300 * k, 420, .8) * np.exp(-T(.24) * 15) * 1.5
    squish *= .6 + .4 * np.sin(2 * np.pi * (38 + 9 * k) * T(.24)) ** 2
    drops = [(.07 + rng.random() * .2, np.sin(2 * np.pi * (700 + 900 * rng.random()) * T(.035) * (1 + 6 * T(.035))) * np.exp(-T(.035) * 120) * .28) for _ in range(7)]
    return room(place([(0, cut), (.004, thud), (.012, squish)] + drops, .4), .12, .4)


def bomb():
    t = T(1.5); n = N(len(t))
    boom = np.sin(2 * np.pi * (34 * t + 20 * (1 - np.exp(-t * 9)) / 9 * 6)) * np.exp(-t * 3.2) * 1.4
    crack = hp(n, 1800) * np.exp(-t * 26); body = lp(n, 520) * np.exp(-t * 4.5) * 2.2
    return room(np.tanh((boom + crack + body) * 1.7), .3, 1.4)


def gong():
    t = T(2.4); ph = 2 * np.pi * np.cumsum(215 * (1 - .12 * (1 - np.exp(-t * 5)))) / SR
    x = sum(a * np.sin(ph * k + p) * np.exp(-t * d) for k, a, d, p in ((1, 1, 1.5, 0), (1.51, .8, 2, 1), (2.03, .6, 2.6, 2), (2.74, .5, 3.4, .4), (3.76, .4, 5, 1.3), (5.2, .3, 8, .2)))
    return x + hp(N(len(t)), 3000) * np.exp(-t * 16) * .7


P = [523.25, 587.33, 659.26, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568]
SFX = {
    'whoosh-1': (whoosh(0), .30), 'whoosh-2': (whoosh(1), .30), 'whoosh-3': (whoosh(2), .28),
    'splat-1': (splat(0), .75), 'splat-2': (splat(1), .75), 'splat-3': (splat(2), .75),
    'combo': (room(bell(523.25, .5) + .5 * bell(1046.5, .5), .25), .45),
    'bonus': (room(place([(i * .055, bell(P[k] * 2, .5)) for i, k in enumerate((0, 2, 3, 5, 7))], .8), .35), .5),
    'freeze': (room(place([(i * .035, bell(3200 - i * 170 + 300 * rng.random(), .5, ((1, 1, 9), (2.7, .5, 14)))) for i in range(12)], .9) + .5 * np.pad(sweep(N(int(.7 * SR)), 6000, 1200, .5) * np.exp(-T(.7) * 5), (0, int(.9 * SR) - int(.7 * SR))), .5, 1.6), .5),
    'bomb': (bomb(), .95),
    'miss': (lp(np.sin(2 * np.pi * np.cumsum(330 * np.exp(-T(.4) * 3.2)) / SR) * np.exp(-T(.4) * 7) + .3 * lp(N(len(T(.4))), 400) * np.exp(-T(.4) * 20), 1500), .45),
    'move': (bell(880, .09, ((1, 1, 45), (3, .3, 70))), .22),
    'confirm': (room(place([(0, bell(659.26, .25, ((1, 1, 14), (2, .4, 20)))), (.07, bell(987.77, .35, ((1, 1, 10), (2, .4, 15))))], .45), .15, .5), .4),
    'tick': (bell(520, .16, ((1, 1, 24), (2.7, .5, 40))) + .4 * np.sin(2 * np.pi * 110 * T(.16)) * np.exp(-T(.16) * 26), .5),
    'go': (room(gong(), .2), .6),
    'fanfare': (room(place([(a, sum(bell(f, d, ((1, 1, 2.6), (2, .6, 3.5), (3, .4, 5), (4, .2, 7))) for f in fs)) for a, d, fs in
                            ((0, .3, (523.25, 659.26)), (.13, .3, (523.25, 659.26)), (.26, .35, (587.33, 783.99)), (.42, 1.4, (659.26, 783.99, 1046.5, 1318.5)))], 1.9), .3, 1.4), .6),
    'over': (room(place([(i * .2, bell(f, 1.0, ((1, 1, 4), (2, .5, 6), (3, .2, 9)))) for i, f in enumerate((783.99, 659.26, 523.25, 392.0))], 1.8), .35, 1.4), .5),
}
OUT.mkdir(parents=True, exist_ok=True)
for name, (x, peak) in SFX.items():
    x = x / np.abs(x).max() * peak
    x[-400:] *= np.linspace(1, 0, 400)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '4', OUT / f'{name}.ogg'],
                   input=x.astype('<f4').tobytes(), check=True)
