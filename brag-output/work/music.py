# Musik + Effekte als ein Stück. 120 BPM, a-Moll, 20 s, 44.1 kHz Stereo.
import numpy as np, wave
SR = 44100; DUR = 20.0; N = int(SR * DUR); BEAT = 0.5; S16 = BEAT / 4
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def add(buf, t0, sig, g=1.0):
    i = int(round(t0 * SR)); j = min(N, i + len(sig))
    if i < N and j > i: buf[i:j] += sig[:j - i] * g
def both(t0, sig, g=1.0, pan=0.0):
    add(L, t0, sig, g * (1 - pan) ** .5 if pan > 0 else g); add(R, t0, sig, g * (1 + pan) ** .5 if pan < 0 else g)
def lp(x, fc):   # Tiefpass im Frequenzbereich, weich
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X /= np.sqrt(1 + (f / fc) ** 4); return np.fft.irfft(X, len(x))
def hp(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / np.sqrt(1 + (fc / np.maximum(f, 1)) ** 4); return np.fft.irfft(X, len(x))
def env(n, a, d):  # Attack, exp. Abklingen
    t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
def saw(f, n, det=0):
    t = np.arange(n) / SR; out = np.zeros(n)
    for k in range(1, 24):
        if f * k > 12000: break
        out += np.sin(2 * np.pi * f * (1 + det) * k * t) / k
    return out * .6

# Akkorde je Takt (2 s): Am F C G, ab 16 s Am
CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
def chord(bar): return [57, 60, 64] if bar >= 8 else CH[bar % 4]
ROOT = lambda bar: chord(bar)[0] - 12 if chord(bar)[0] > 50 else chord(bar)[0]

# Pad (ganzes Stück, leise, weich)
for bar in range(10):
    n = int(2 * SR) + 4000; t0 = bar * 2
    sig = sum(saw(mtof(m), n, d) for m in chord(bar) for d in (-.004, .004))
    e = np.minimum(1, np.arange(n) / (.25 * SR)) * np.minimum(1, (n - np.arange(n)) / (.15 * SR))
    g = .05 if bar < 1 else .06
    if bar == 9: e *= np.linspace(1, .0, n) ** 1.5
    add(L, t0, lp(sig * e, 1400), g); add(R, t0, lp(np.roll(sig, 300) * e, 1400), g)

# Pluck-Arpeggio in 16teln, mit Echo (punktierte Achtel)
pl = np.zeros(N)
for i in range(int(19 / S16)):
    t0 = i * S16; bar = int(t0 // 2); c = chord(bar)
    m = (c + [c[0] + 12])[[0, 1, 2, 3, 2, 1, 3, 2][i % 8]] + 12
    n = int(.35 * SR); tt = np.arange(n) / SR
    s = (np.sin(2 * np.pi * mtof(m) * tt) + .3 * np.sin(4 * np.pi * mtof(m) * tt)) * env(n, .003, .09)
    g = (.11 if i % 4 == 0 else .07) * (0.8 if t0 < 3 else 1)
    add(pl, t0, s, g)
d = int(.375 * SR); echo = np.zeros(N); echo[d:] = pl[:-d] * .28; echo[2 * d:] += pl[:-2 * d] * .1
L += pl + lp(echo, 3000); R += pl * .9 + lp(np.roll(echo, 400), 3000)

# Drums ab dem Drop (3,0 s) bis 19 s
kick_env = np.zeros(N)
def kick(t0, g=.75):
    n = int(.35 * SR); tt = np.arange(n) / SR
    f = 45 + 85 * np.exp(-tt / .04); ph = 2 * np.pi * np.cumsum(f) / SR
    both(t0, np.sin(ph) * env(n, .001, .16), g)
    i = int(t0 * SR); j = min(N, i + int(.3 * SR)); kick_env[i:j] = np.maximum(kick_env[i:j], np.exp(-np.arange(j - i) / SR / .12))
def snare(t0, g=.2):
    n = int(.25 * SR); s = hp(rng.standard_normal(n), 1500) * env(n, .001, .06)
    tt = np.arange(n) / SR; s += np.sin(2 * np.pi * 190 * tt) * env(n, .001, .05) * .6
    both(t0, s, g)
def hat(t0, g=.05, pan=.2):
    n = int(.06 * SR); both(t0, hp(rng.standard_normal(n), 7000) * env(n, .0005, .015), g, pan)
for b in range(6, 38):
    t0 = b * BEAT; kick(t0, .8 if b in (6, 32) else .7)
    if b % 2 == 1: snare(t0)
    hat(t0 + BEAT / 2, .06, .25); hat(t0 + BEAT / 4, .025, -.25); hat(t0 + 3 * BEAT / 4, .025, -.25)
kick(19.0, .6)

# Bass in Achteln ab dem Drop, mit Sidechain zum Kick
bs = np.zeros(N)
for i in range(6 * 2, 38 * 2):
    t0 = i * BEAT / 2; bar = int(t0 // 2); m = ROOT(bar) - 12 + (12 if i % 4 == 3 else 0)
    n = int(.24 * SR); s = saw(mtof(m), n) * env(n, .004, .18)
    add(bs, t0, s, .2)
n = int(1.2 * SR); add(bs, 19.0, saw(mtof(45 - 12), n) * env(n, .004, .4), .22)
bs = lp(bs, 600) * (1 - .6 * kick_env)
L += bs; R += bs

# Übergänge: weicher Whoosh (gefiltertes Rauschen) unter jedem Schnitt, leise
def whoosh(tc, g=.06, dur=.6):
    n = int(dur * SR); x = rng.standard_normal(n); tt = np.linspace(0, 1, n)
    e = np.sin(np.pi * tt) ** 2
    x = lp(hp(x, 400), 2500) * e
    add(L, tc - dur / 2, x, g); add(R, tc - dur / 2 + .01, x, g)
for tc in (5, 9, 13, 16): whoosh(tc)
# Riser vor dem Drop (1,5-3,0 s) und tiefer Aufprall bei 3,0
n = int(1.5 * SR); tt = np.linspace(0, 1, n)
rs = lp(hp(rng.standard_normal(n), 800), 4000) * tt ** 2.5
add(L, 1.5, rs, .07); add(R, 1.5, rs, .07)
n = int(1.2 * SR); tt = np.arange(n) / SR
boom = np.sin(2 * np.pi * 40 * tt) * env(n, .002, .45); both(3.0, boom, .35); both(16.0, boom, .3)

# Mischung: sanfte Sättigung, Ausblenden, Normalisieren
mix = np.stack([L, R], 1)
fade = np.ones(N); k = int(.8 * SR); fade[-k:] = np.linspace(1, 0, k) ** 2; fade[:int(.02 * SR)] = np.linspace(0, 1, int(.02 * SR))
mix *= fade[:, None]
mix = np.tanh(mix * 1.1) ; mix /= np.abs(mix).max() / .89
with wave.open('music.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok', mix.shape)
