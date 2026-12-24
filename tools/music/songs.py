"""《疯狂的水果》原创配乐。旋律、和声、节奏全部在这里写出，没有引用现成歌曲。"""
from engine import Song, mel, hits, at, pitch, beats

K, S, H, OH, CR, T1, T2, T3, CP, CC = 36, 38, 42, 46, 49, 48, 45, 41, 39, 52


def chord(names, t, d, vel=90):
    return [dict(t=t, d=d, p=pitch(n), v=vel) for n in names.split()]


def prog(chords, bar=4, fn=None, start=0):
    out = []
    for i, c in enumerate(chords):
        out += fn(c, start + i * bar)
    return out


def rhythm(names, t, pat, step=0.5, vel=95, d=None):
    out = []
    for i, c in enumerate(pat.replace(' ', '')):
        if c != '.':
            out += chord(names, t + i * step, d or step * 0.85, vel + (14 if c == 'X' else 0))
    return out


def roots(seq, pat, step=0.5, start=0, vel=105, d=None):
    out = []
    for i, r in enumerate(seq):
        out += rhythm(r, start + i * 4, pat, step, vel, d)
    return out


def check(text, n):
    assert abs(beats(text) - n) < 1e-6, (beats(text), n, text)
    return text


def four(a, b):
    return [float(x) for x in range(a, b)]


def juice_rush():
    """果汁冲刺：128 BPM，大房间舞曲。"""
    s = Song(128, 40)
    A = ['A3 C4 E4', 'F3 A3 C4', 'C4 E4 G4', 'G3 B3 D4']
    R = ['A1', 'F1', 'C2', 'G1']
    hook = check('E5/.75 E5/.75 G5/.5 A5/.5 G5/.5 E5/.5 D5/.5 | C5/.75 C5/.75 D5/.5 E5/1 A4/1 |'
                 'G4/.75 G4/.75 C5/.5 E5/.5 D5/.5 C5/.5 D5/.5 | B4/.75 D5/.75 G5/.5 E5/1 r/1', 16)
    hook2 = check('E5/.75 E5/.75 G5/.5 A5/.5 C6/.5 A5/.5 G5/.5 | A5/.75 G5/.75 E5/.5 C5/1 D5/1 |'
                  'E5/.75 G5/.75 C6/.5 B5/.5 G5/.5 E5/.5 G5/.5 | D5/.75 G5/.75 B5/.5 D6/1 B5/1', 16)
    verse = check('A4/.5 r/.5 E4/.5 A4/.5 C5/.5 r/.5 B4/.5 A4/.5 | A4/.5 r/.5 F4/.5 A4/.5 C5/1 D5/1 |'
                  'E5/.5 r/.5 C5/.5 G4/.5 E5/.5 r/.5 D5/.5 C5/.5 | D5/.5 r/.5 B4/.5 G4/.5 D5/1 r/1', 16)
    # 0–8 前奏+主歌，8–12 推进，12–28 高潮，28–32 过渡，32–40 高潮再现
    s.inst(80, mel(verse, 0) + mel(verse, 16), -21, -0.2, 0.4, name='verse', duck=True)
    pluck = lambda c, t: [n for i, k in enumerate([0, 1, 2, 1, 0, 2, 1, 2] * 2) for n in chord(c.split()[k], t + i * .25, .2, 88 + 10 * (i % 4 == 0))]
    s.inst(11, prog(A * 2, fn=pluck), -21, 0.3, 0.4, name='pluck', duck=True)
    s.supersaw(prog(A, fn=lambda c, t: rhythm(c, t, 'x' * 16, .25), start=32), -19, detune=.015, sweep=((32, 500), (48, 7000)), name='build')
    stab = lambda c, t: rhythm(c, t, 'X..X..X.X..X..X.', .25, 95, .22)
    s.supersaw(prog(A * 4, fn=stab, start=48) + prog(A * 2, fn=stab, start=128), -18.5, 6500, .018, name='stab')
    lead = at(mel(hook), 48) + at(mel(hook2), 64) + at(mel(hook), 80) + at(mel(hook2), 96) + at(mel(hook), 128) + at(mel(hook2), 144)
    s.supersaw(lead, -16.5, 7500, .02, 7, r=.12, send=.35, name='lead')
    s.supersaw(at(lead, 0, 12), -26, 9000, .01, 3, name='lead8')
    s.inst(0, prog(A, fn=lambda c, t: rhythm(c, t, 'X..X..X.', .5, 80, 1.2), start=112), -19, 0, .5, name='piano')
    s.inst(48, prog(A, fn=lambda c, t: chord(c, t, 4, 80), start=112), -25, 0, .6, name='str')
    off = '.x.x.x.x'
    s.bass(roots(R, 'x..x..x.', .5, 16), -16, 500, name='bassV')
    s.bass(roots(R * 4, off, .5, 48) + roots(R * 2, off, .5, 128), -13.5, 900, 3, name='bass')
    s.kick(four(16, 32) + [32 + i for i in range(8)] + [40 + i / 2 for i in range(12)] + four(48, 112) + four(128, 160), -11)
    cl = [b for b in list(range(17, 32, 2)) + list(range(49, 112, 2)) + list(range(129, 160, 2))]
    s.clap(cl, -17)
    s.clap([40 + i * .25 for i in range(28)], -22, name='roll', vel=None)
    s.hat([b + .5 for b in four(16, 48) + four(48, 112) + four(128, 160)], -23, True, 'oh')
    s.hat([i * .25 for i in range(192, 448)] + [i * .25 for i in range(512, 640)], -28, vel=[1, .5, .8, .5])
    s.crash([48, 80, 112, 128], -22)
    s.riser(36, 12, -20); s.riser(120, 8, -20, 'r2')
    return s.render(.75)


def full_heat():
    """热力全开：150 BPM，体育场摇滚。"""
    s = Song(150, 44)
    def riff(root, t):
        p = pitch(root)
        out = []
        for b, d, o in [(0, .45, 0), (.5, .2, 0), (.75, .2, 0), (1, .45, 3), (1.5, .45, 0), (2, .2, 0), (2.25, .2, 0), (2.5, .45, 5), (3, .45, 3), (3.5, .45, 0)]:
            out += [dict(t=t + b, d=d, p=p + o, v=112 if d > .3 else 92), dict(t=t + b, d=d, p=p + o + 7, v=105 if d > .3 else 86)]
        return out
    def power(root, t, d=3.9):
        p = pitch(root)
        return [dict(t=t, d=d, p=p + k, v=110) for k in (0, 7, 12)]
    V = ['E2', 'E2', 'G2', 'A2']
    C = ['E2', 'C2', 'G2', 'D2']
    g = prog(V * 2, fn=riff)
    ch = lambda st: [n for i, c in enumerate(C * 2) for n in power(c, st + i * 4, 1.4) + power(c, st + i * 4 + 1.5, 1.4) + power(c, st + i * 4 + 3, .9)]
    gtr = g + prog(V, fn=riff, start=32) + ch(48) + prog(V, fn=riff, start=80) + ch(96) + [n for i, c in enumerate(['A2', 'B2', 'C3', 'D3']) for n in power(c, 128 + i * 4)] + ch(144)
    s.inst(30, gtr, -18, -.65, .1, low=5200, high=90, name='gtrL', human=.004)
    s.inst(29, gtr, -18, .65, .1, low=5500, high=90, name='gtrR', human=.011)
    s.inst(33, roots(['E1', 'E1', 'G1', 'A1'] * 3, 'xxxxxxxx') + roots(['E1', 'C1', 'G1', 'D1'] * 2, 'xxxxxxxx', .5, 48)
           + roots(['E1', 'E1', 'G1', 'A1'], 'xxxxxxxx', .5, 80) + roots(['E1', 'C1', 'G1', 'D1'] * 2, 'xxxxxxxx', .5, 96) + roots(['A1', 'B1', 'C2', 'D2'], 'xxxxxxxx', .5, 128)
           + roots(['E1', 'C1', 'G1', 'D1'] * 2, 'xxxxxxxx', .5, 144), -14.5, 0, 0, low=2500, drive=2, name='bass')
    chorus = check('B4/1 E5/1 G5/1.5 F#5/.5 | E5/1.5 D5/.5 E5/1 C5/1 | B4/1 D5/1 G5/1.5 A5/.5 | F#5/2 D5/1 r/1 |'
                   'B4/1 E5/1 G5/1.5 A5/.5 | B5/1.5 A5/.5 G5/1 E5/1 | D5/1 G5/1 B5/1.5 A5/.5 | A5/3 r/1', 32)
    solo = check('E5/.5 G5/.5 A5/.5 G5/.5 E5/.5 D5/.5 E5/1 | r/.5 B4/.5 D5/.5 E5/.5 G5/.5 E5/.5 D5/1 |'
                 'G5/.5 A5/.5 B5/.5 A5/.5 G5/.5 E5/.5 D5/1 | ~A5/1 G5/.5 E5/.5 ~A5/2', 16)
    lead = mel(chorus, 48) + mel(chorus, 96) + mel(chorus, 144) + mel(solo, 80)
    s.inst(30, lead, -16.5, 0, .45, vib=50, low=6500, high=200, name='lead')
    s.supersaw(mel(chorus, 96, tr=12) + mel(chorus, 144, tr=12), -24, 7000, .015, 5, send=.4, duck=False, name='synth')
    s.inst(18, [n for i, c in enumerate(['E3 G3 B3', 'E3 G3 C4', 'D3 G3 B3', 'D3 F#3 A3'] * 2) for st in (48, 96, 144) for n in chord(c, st + i * 4, 3.9, 85)], -25, 0, .3, name='organ')
    a = hits('X...o.x.x...o.o.', K) + hits('....X.......X...', S) + hits('x.x.x.x.x.x.x.x.', H, vel=80)
    b = hits('X..x..X.X..x..x.', K) + hits('....X..o....X..o', S) + hits('X...X...X...X...', OH, vel=70)
    fill = hits('X...X...', K) + hits('....X...xxxxXXXX', S) + hits('........x.x.....', T1)
    fill2 = hits('X.......X.......', K) + hits('XX..xx..', T1) + [dict(n, t=n['t'] + 1) for n in hits('XX..xx..', T2)] + hits('........XXXXXXXX', S)
    dr = []
    for bar in range(44):
        base = b if (12 <= bar < 20 or 24 <= bar < 32 or bar >= 36) else a
        if bar in (11, 19, 23, 43): base = fill
        if bar == 35: base = fill2
        if 32 <= bar < 35: base = hits('X...X...X...X...', K) + hits('x.x.x.x.x.x.x.x.' if bar < 34 else 'xxxxxxxxxxxxxxxx', S, vel=80 + 8 * (bar - 32))
        dr += at(base, bar * 4)
    dr += [dict(t=x, d=1, p=CR, v=110) for x in (0, 48, 80, 96, 144, 160)]
    s.inst(16, dr, -11.5, 0, .14, drums=True, name='drums', human=.003)
    s.kick([n['t'] for n in dr if n['p'] == K], -17)
    s.clap([st + i for st in (48, 96, 144) for i in range(1, 32, 2)], -21)
    s.riser(136, 8, -22)
    return s.render(.25, 1.5)


def field_sprint():
    """极速闪切：174 BPM，鼓打贝斯。"""
    s = Song(174, 48)
    P = ['D3 F3 A3 C4', 'Bb2 D3 F3 A3', 'F3 A3 C4 E4', 'C3 E3 G3 D4']
    pads = lambda st, n: [x for i in range(n) for x in chord(P[i % 4], st + i * 8, 7.9, 85)]
    s.inst(89, pads(0, 24), -23, 0, .5, name='pad', duck=True)
    s.supersaw(pads(64, 8) + pads(144, 6), -23, 3500, .02, send=.3, name='pad2')
    arp = lambda st, n: [x for i in range(n) for j, k in enumerate([0, 2, 1, 3, 2, 1, 3, 2] * 4) for x in chord(P[i % 4].split()[k], st + i * 8 + j * .25, .2, 80 + 14 * (j % 4 == 0))]
    s.supersaw(at(arp(0, 8), 0, 24), -24, 4500, .008, 3, r=.05, send=.5, name='arp')
    s.supersaw(at(arp(144, 6), 0, 24), -26, 6000, .008, 3, r=.05, send=.5, name='arp2')
    m = check('A4/1.5 D5/.5 F5/1 E5/1 | D5/1.5 C5/.5 A4/2 | D5/1.5 F5/.5 A5/1 G5/1 | F5/1 E5/.5 D5/.5 F5/2 |'
              'A5/1.5 G5/.5 E5/1 C5/1 | A5/1 G5/1 E5/2 | G5/1.5 E5/.5 C5/1 D5/1 | E5/3 r/1', 32)
    s.supersaw(mel(m, 64) + mel(m, 96) + mel(m, 144), -17, 6500, .018, 7, r=.15, send=.4, name='lead')
    s.inst(0, mel(m, 32), -18, 0, .5, name='piano')
    s.inst(0, [x for i in range(2) for x in chord(P[i], 128 + i * 8, 7, 80)], -21, 0, .6, name='piano2')
    B = ['D1', 'D1', 'Bb0', 'Bb0', 'F1', 'F1', 'C1', 'C1']
    s.bass(roots(B * 2, 'x.....x...x.x...', .25, 64, d=.6) + roots(['D1', 'D1', 'Bb0', 'Bb0', 'F1', 'F1', 'C1', 'C1'], 'x..x..x...x.x.x.', .25, 144, d=.45), -12.5, 1100, 4, name='reese')
    s.bass(roots(B, 'x.......x.......', .25, 32, d=1.8) + roots(B[:4], 'x...............', .25, 176, d=3), -16, 350, name='sub', pluck=False)
    kk, sn = [], []
    for bar in list(range(16, 32)) + list(range(36, 48)):
        kk += [bar * 4 + x for x in ((0, 2.5) if bar % 4 != 3 else (0, 1.75, 2.5))]
        sn += [bar * 4 + 1, bar * 4 + 3]
    s.kick(kk + [b * 4 for b in range(8, 16)], -11.5, deep=52)
    s.clap(sn, -14.5, name='snare')
    ghosts = [n for bar in list(range(16, 32)) + list(range(36, 48)) for n in at(hits('....X..o.o..X..o', S, vel=95), bar * 4)]
    s.inst(24, ghosts + [dict(t=t, d=1, p=CR, v=105) for t in (0, 64, 96, 144)], -15, 0, .15, drums=True, name='break')
    s.hat([i * .25 for i in range(16 * 8, 16 * 32)] + [i * .25 for i in range(16 * 36, 16 * 48)], -26, vel=[1, .45, .7, .45])
    s.hat([b + .5 for b in four(64, 128) + four(144, 192)], -26, True, 'oh')
    s.riser(48, 16, -20); s.riser(132, 12, -19, 'r2')
    s.clap([56 + i * .5 for i in range(8)] + [60 + i * .25 for i in range(14)] + [140 + i * .25 for i in range(14)], -22, name='roll')
    return s.render(.6, 2.2)


def mountain_gate():
    """山门晨练：112 BPM，笛子、古筝、二胡、大鼓。"""
    s = Song(112, 36)
    dizi = check('A5/1 !C6/.5 A5/.5 G5/.5 A5/.5 E5/1 | D5/.5 E5/.5 G5/.5 A5/.5 !E5/2 | ~A5/1 C6/.5 D6/.5 E6/1 D6/.5 C6/.5 | A5/.5 C6/.5 G5/.5 E5/.5 !A5/2 |'
                 'E6/1 D6/.5 C6/.5 D6/1 A5/1 | C6/.5 A5/.5 G5/.5 E5/.5 G5/1 A5/1 | D5/.5 E5/.5 G5/.5 A5/.5 C6/.5 A5/.5 G5/.5 E5/.5 | D5/.5 E5/.5 G5/.5 E5/.5 !A5/2', 32)
    erhu = check('~A4/2 C5/1 D5/1 | ~E5/3 D5/.5 C5/.5 | ~D5/1.5 E5/.5 G5/1 E5/1 | ~A4/3 r/1 |'
                 '~C5/2 D5/1 E5/1 | ~G5/1.5 A5/.5 G5/1 E5/1 | ~D5/1 C5/.5 A4/.5 G4/1 C5/1 | ~A4/4', 32)
    z = lambda ns, t: [dict(t=t + i * .25, d=.6, p=pitch(n), v=92 + (14 if i % 4 == 0 else 0) - (10 if i % 2 else 0)) for i, n in enumerate(ns.split() * 2)]
    Am, F, C, G = 'A3 E4 A4 C5 D5 C5 A4 E4', 'F3 C4 A4 C5 D5 C5 A4 C4', 'C4 G4 C5 D5 E5 D5 C5 G4', 'G3 D4 G4 A4 D5 A4 G4 D4'
    Z = [Am, Am, C, G, Am, F, G, Am]
    zh = [n for st in range(32) for n in z(Z[st % 8], st * 4) if not (16 <= st < 20)] + [n for st in range(16, 20) for n in z(Z[st % 8], st * 4) if (n['t'] % 1) == 0]
    zh += [n for st in range(32, 36) for n in z(Z[st % 8], st * 4)]
    gliss = lambda t: [dict(t=t + i * .06, d=.8, p=p, v=80 + i * 2) for i, p in enumerate([57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88])]
    s.inst(107, zh + gliss(15) + gliss(79) + gliss(127), -18, .35, .4, name='zheng')
    s.inst(73, mel(dizi, 16) + mel(dizi, 80) + mel(check('A5/1 !C6/.5 A5/.5 G5/.5 A5/.5 E5/1 | D5/.5 E5/.5 G5/.5 A5/.5 !E5/2 | ~A5/1 C6/.5 D6/.5 E6/1 D6/.5 C6/.5 | A5/.5 C6/.5 G5/.5 E5/.5 !A5/2', 16), 128),
           -15.5, -.15, .5, vib=45, name='dizi')
    s.inst(110, mel(erhu, 48) + at(mel(erhu, 80), 0, 0, -14), -17, .1, .5, vib=60, low=6500, name='erhu')
    s.inst(48, [n for i, c in enumerate(['A2 E3 A3 C4', 'A2 E3 A3 C4', 'C3 G3 C4 E4', 'G2 D3 G3 B3', 'A2 E3 A3 C4', 'F2 C3 A3 C4', 'G2 D3 G3 B3', 'A2 E3 A3 E4'] * 2) for n in chord(c, 80 + i * 4, 3.9, 78) if 80 + i * 4 < 144], -22, 0, .5, name='str')
    s.inst(32, roots(['A1', 'A1', 'C2', 'G1', 'A1', 'F1', 'G1', 'A1'] * 4 + ['A1', 'A1', 'C2', 'G1'], 'x..x..x.')[24:], -15, 0, .05, name='bass')
    big = 'X..x..x.X.x.xx..'
    big2 = 'X..x..x.X.xxXxXx'
    tk = [n for b in range(36) for n in at(hits(big2 if b % 4 == 3 else big, 45, vel=100), b * 4) if not 16 <= b < 19] + [n for b in range(16, 19) for n in at(hits('X.......x.......', 45), b * 4)]
    s.inst(116, tk, -12.5, 0, .3, name='taiko')
    s.inst(117, [n for b in range(4, 36) for n in at(hits('..x...xx..x..x.x', 57, vel=85), b * 4)], -20, -.3, .3, name='tom')
    s.inst(115, [n for b in range(36) for n in at(hits('x...x...x...x.x.', 76, vel=85), b * 4)], -23, .4, .3, name='block')
    s.kick([b * 4 + x for b in list(range(8, 16)) + list(range(20, 36)) for x in (0, 1.5, 2)], -15, deep=50)
    s.gong([0, 48, 80, 128], -21, 230, -.14, 3)
    s.gong([b * 4 + x for b in range(4, 36, 2) for x in (3, 3.5)], -26, 620, .1, .7, .3, 'xiaoluo')
    return s.render(.35, 2.4, -8)


def drunken_step():
    """醉步：96 BPM，功夫嘻哈。"""
    s = Song(96, 28, swing=.28)
    pipa = check('E4/.5 G4/.25 A4/.25 r/.25 A4/.25 G4/.5 E4/.25 D4/.25 E4/.5 r/1 | D4/.5 E4/.25 G4/.25 r/.25 E4/.25 D4/.5 B3/.25 D4/.25 E4/.5 r/1 |'
                 'E4/.5 G4/.25 A4/.25 r/.25 B4/.25 A4/.5 G4/.25 E4/.25 D5/.5 B4/1 | A4/.25 G4/.25 E4/.25 D4/.25 E4/.5 B3/.5 E4/1 r/1', 16)
    s.inst(106, [n for i in (0, 1, 2, 4, 5, 6) for n in mel(pipa, i * 16)] + [n for n in mel(pipa, 48) if n['t'] < 56], -16, -.25, .25, name='pipa')
    s.inst(15, [n for i in (2, 5, 6) for n in at(mel(pipa, i * 16), 0, 12, -20)], -23, .4, .4, name='yangqin')
    er = check('r/2 ~B4/1.5 A4/.5 | ~G4/1 E4/1 r/2 | r/1 ~E5/1.5 D5/.5 B4/1 | ~A4/1.5 G4/.5 ~E4/2', 16)
    er2 = check('~E5/2 D5/1 B4/1 | ~D5/1.5 E5/.5 ~G5/2 | ~A5/1.5 G5/.5 E5/1 D5/1 | ~B4/1 D5/1 ~E5/2', 16)
    s.inst(110, mel(er, 32) + mel(er2, 48) + mel(er, 80) + mel(er2, 96), -17, .15, .5, vib=70, low=5500, name='erhu')
    s.inst(75, mel(check('B5/.5 A5/.5 G5/.5 E5/.5 !G5/2 | r/2 D5/.5 E5/.5 G5/.5 B5/.5 | !A5/3 r/1 | G5/.5 E5/.5 D5/.5 B4/.5 !E5/2', 16), 64), -17, 0, .6, vib=40, name='flute')
    s.inst(4, [n for i, c in enumerate(['E3 G3 B3 D4', 'C3 E3 G3 B3', 'A2 E3 G3 C4', 'B2 D3 F#3 A3'] * 7) for n in rhythm(c, i * 4, 'x.....x.', .5, 78, 1.8)], -22, .1, .3, name='ep')
    s.bass([n for i, r in enumerate(['E1', 'C1', 'A1', 'B0'] * 7) for n in rhythm(r, i * 4, 'X..x..x...x.x...', .25, 100, .42)], -12.5, 420, 2.2, duck=False, name='bass')
    bars = [b for b in range(28) if b not in (15,)]
    s.kick([b * 4 + x for b in bars for x in (0, .75, 2.5)], -11, deep=46)
    s.clap([b * 4 + x for b in bars for x in (1, 3)], -14.5, name='snare')
    s.inst(25, [n for b in range(28) for n in at(hits('x.xox.xox.xox.xx', H, vel=80) + hits('....X..o.o..X...', S, vel=90) + (hits('........xxXxxXXX', T1) if b % 8 == 7 else []), b * 4)], -17, 0, .12, drums=True, name='kit')
    s.inst(115, [n for b in range(28) for n in at(hits('..x..x....x..x..', 72, vel=90), b * 4)], -23, .45, .35, name='block')
    s.gong([0, 32, 64, 80, 96], -22, 260, -.16, 2.6)
    s.gong([b * 4 + 3.5 for b in range(1, 28, 2)], -24, 640, .12, .6, -.35, 'xiaoluo')
    return s.render(.3, 1.6)


def arena_showdown():
    """擂台争锋：140 BPM，功夫摇滚。"""
    s = Song(140, 40)
    def chug(r, t):
        p = pitch(r)
        return [dict(t=t + i * .25, d=.2 if c == 'x' else .45, p=p + k, v=112 if c == 'X' else 90) for i, c in enumerate('X.xxX.xxX.xxX.X.') if c != '.' for k in (0, 7)]
    def power(r, t):
        p = pitch(r)
        return [dict(t=t + b, d=d, p=p + k, v=110) for b, d in ((0, 1.4), (1.5, 1.4), (3, .9)) for k in (0, 7, 12)]
    V, C = ['D2', 'D2', 'C2', 'D2'], ['D2', 'F2', 'G2', 'A2', 'Bb2', 'F2', 'C3', 'D3']
    g = prog(V * 3, fn=chug) + prog(C, fn=power, start=48) + prog(V, fn=chug, start=96) + prog(C * 2, fn=power, start=112)
    g = [n for n in g if n['t'] < 160]
    s.inst(30, g, -18.5, -.65, .08, low=5000, high=90, name='gtrL', human=.004)
    s.inst(29, g, -18.5, .65, .08, low=5200, high=90, name='gtrR', human=.01)
    s.inst(33, roots(['D1', 'D1', 'C1', 'D1'] * 3, 'x.xxx.xxx.xxx.x.', .25) + roots(['D1', 'F1', 'G1', 'A1', 'Bb0', 'F1', 'C1', 'D1'], 'xxxxxxxx', .5, 48) + roots(['D1', 'D1', 'C1', 'D1'], 'x.xxx.xxx.xxx.x.', .25, 96)
           + roots(['D1', 'F1', 'G1', 'A1', 'Bb0', 'F1', 'C1', 'D1', 'D1', 'F1', 'G1', 'A1'], 'xxxxxxxx', .5, 112), -14.5, 0, 0, low=2200, drive=2, name='bass')
    theme = check('D5/.5 F5/.5 G5/.5 A5/1 G5/.5 A5/1 | C6/.5 A5/.5 G5/.5 F5/1 G5/.5 A5/1 | D6/1 C6/.5 A5/.5 G5/.5 A5/.5 C6/1 | A5/1.5 G5/.5 A5/2 |'
                  'D6/.5 F6/.5 D6/.5 C6/1 A5/.5 C6/1 | A5/.5 C6/.5 A5/.5 G5/1 F5/.5 A5/1 | G5/.5 F5/.5 D5/.5 C5/.5 D5/.5 F5/.5 G5/1 | F5/.5 G5/.5 A5/.5 C6/.5 !D6/2', 32)
    th = mel(theme, 48) + mel(theme, 112) + [n for n in mel(theme, 144) if n['t'] < 160]
    s.inst(111, th, -17.5, .15, .4, vib=35, low=6000, high=300, name='suona')
    s.inst(48, at(th, 0, -12), -20, 0, .4, name='strings')
    s.inst(56, [n for n in at(th, 0, -12) if n['t'] >= 112], -21, -.2, .4, name='brass')
    trem = lambda ns, t: [dict(t=t + i * 1 + j * .125, d=.12, p=pitch(n), v=88 + (16 if j == 0 else 0)) for i, n in enumerate(ns.split()) for j in range(8)]
    lick = check('D4/.5 F4/.25 G4/.25 A4/.5 G4/.25 F4/.25 D4/.5 C4/.5 D4/1 | A4/.5 C5/.25 D5/.25 C5/.5 A4/.25 G4/.25 A4/.5 G4/.5 F4/1 |'
                 'G4/.5 A4/.25 C5/.25 D5/.5 C5/.25 A4/.25 G4/.5 F4/.5 G4/1 | F4/.25 G4/.25 A4/.25 C5/.25 A4/.25 G4/.25 F4/.25 C4/.25 D4/2', 16)
    s.inst(106, mel(lick, 16) + mel(lick, 32) + trem('D4 F4 G4 A4 D5 C5 A4 G4', 80) + trem('D5 F5 D5 C5 A4 C5 D5 A5', 88) + mel(lick, 96), -16.5, -.2, .3, name='pipa')
    s.inst(107, at(mel(lick, 32), 0, 12, -10) + at(mel(lick, 96), 0, 12, -10), -21, .4, .4, name='zheng')
    s.inst(110, mel(check('~D5/2 C5/1 A4/1 | ~G4/1.5 A4/.5 ~C5/2 | ~D5/1.5 F5/.5 G5/1 F5/1 | ~A5/4', 16), 80), -16, .1, .5, vib=65, low=6500, name='erhu')
    v = hits('X..xX.x.X..xX.x.', K) + hits('....X.......X..o', S) + hits('x.x.x.x.x.x.x.x.', H, vel=80)
    c = hits('X.x.X.x.X.x.X.xx', K) + hits('....X.......X...', S) + hits('X...X...X...X...', CC, vel=60)
    f = hits('X...X...X...X...', K) + hits('XxXx....XxXx....', T1) + hits('....XxXx....XXXX', T3) + hits('............xxxx', S)
    dr = []
    for b in range(40):
        if b < 4 or 20 <= b < 24: continue
        dr += at(f if b in (11, 19, 27, 39) else (c if 12 <= b < 20 or b >= 28 else v), b * 4)
    dr += [dict(t=t, d=1, p=CR, v=110) for t in (0, 16, 48, 96, 112, 144)]
    s.inst(16, dr, -12.5, 0, .14, drums=True, name='drums', human=.003)
    s.kick([n['t'] for n in dr if n['p'] == K], -18)
    s.inst(116, [n for b in range(40) for n in at(hits('X..xX..xX.xxXxXx' if b % 4 == 3 else 'X..x..x.X..x..x.', 43), b * 4)], -14, 0, .25, name='taiko')
    s.gong([0, 48, 80, 112, 144], -20, 210, -.15, 3)
    s.gong([b * 4 + x for b in range(4, 40) for x in ((1.5, 3.5) if b % 2 else (3,))], -26, 660, .1, .5, .35, 'xiaoluo')
    s.riser(88, 8, -23)
    return s.render(.2, 1.7)


def fruit_market():
    """水果市集：108 BPM，首页用的轻快小调。"""
    s = Song(108, 32)
    tune = check('E5/.5 G5/.5 C6/1 A5/.5 G5/.5 E5/1 | D5/.5 E5/.5 F5/.5 A5/.5 G5/2 | E5/.5 G5/.5 C6/1 D6/.5 C6/.5 A5/1 | G5/.5 F5/.5 E5/.5 D5/.5 C5/2 |'
                 'A5/.5 C6/.5 A5/.5 F5/.5 A5/1 C6/1 | G5/.5 C6/.5 G5/.5 E5/.5 G5/2 | F5/.5 E5/.5 D5/.5 F5/.5 A5/1 G5/1 | B4/.5 D5/.5 G5/.5 B5/.5 C6/2', 32)
    P = ['C4 E4 G4', 'F4 A4 C5', 'C4 E4 A4', 'G3 B3 D4', 'F4 A4 C5', 'C4 E4 G4', 'D4 F4 A4', 'G3 B3 D4']
    R = ['C2', 'F1', 'A1', 'G1', 'F1', 'C2', 'D2', 'G1']
    s.inst(24, [n for i, c in enumerate(P * 4) for n in rhythm(c, i * 4, 'x..xx.x.', .5, 85, .5)], -19, -.3, .25, name='uke')
    s.inst(12, mel(tune, 32) + mel(tune, 96), -17, .2, .35, name='marimba')
    s.inst(78, mel(tune, 64) + at(mel(tune, 96), 0, 0, -10), -20, 0, .45, vib=25, name='whistle')
    s.inst(11, [n for i, c in enumerate(P * 4) for j, k in enumerate([0, 1, 2, 1]) for n in at(chord(c.split()[k], i * 4 + j + .5, .5, 75), 0, 12)], -25, .4, .4, name='vibes')
    s.inst(32, roots(R * 4, 'x..x..x.'), -15, 0, .05, name='bass')
    s.kick([b + x for b in range(16, 128, 4) for x in (0, 2)], -15)
    s.inst(8, [n for b in range(32) for n in at(hits('x.x.x.x.x.x.x.xx', 70, vel=70) + (hits('....x.......x...', CP) if b >= 4 else []) + hits('x..x..x.', 63, step=.5, vel=70), b * 4)], -20, .1, .25, drums=True, name='perc')
    return s.render(.3, 1.4)


SONGS = {f.__name__.replace('_', '-'): f for f in (fruit_market, juice_rush, full_heat, field_sprint, mountain_gate, drunken_step, arena_showdown)}
