# Canción de ejemplo de WaveLoop, sintetizada desde cero (dominio público / CC0).
# 96 BPM, La menor: Am – F – C – G, 8 compases + final. Batería, bajo, pad, guitarra rítmica y un solo rápido.
import numpy as np, wave, sys
SR = 44100
BPM = 96
beat = 60 / BPM
bars = 8
total = bars * 4 * beat + 1.6
N = int(total * SR)
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(7)

def add(sig, t, pan=0.0, gain=1.0):
    i = int(t * SR); j = min(N, i + len(sig))
    if j <= i: return
    s = sig[: j - i] * gain
    L[i:j] += s * np.sqrt(0.5 * (1 - pan)); R[i:j] += s * np.sqrt(0.5 * (1 + pan))

def env(n, a=0.005, d=0.3, s=0.0, rel=0.05):
    t = np.arange(n) / SR
    e = np.minimum(t / a, 1.0) * ((1 - s) * np.exp(-t / d) + s)
    r = int(rel * SR)
    if r and n > r: e[-r:] *= np.linspace(1, 0, r)
    return e

def note_hz(n):  # n: semitonos desde A4
    return 440 * 2 ** (n / 12)

def kick():
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
def snare():
    n = int(0.25 * SR); t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    noise = np.convolve(noise, [1, -0.6], 'same')
    return (0.6 * noise * np.exp(-t * 18) + 0.5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25)) * 0.6
def hat(open_=False):
    n = int((0.18 if open_ else 0.05) * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(4) / 4, 'same')
    return x * np.exp(-t * (14 if open_ else 70)) * 0.25

def pluck(hz, dur, bright=0.5):  # Karplus-Strong simple
    n = int(dur * SR); p = max(2, int(SR / hz))
    buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = (buf[i % p] + buf[(i + 1) % p]) * 0.5 * (0.996 if bright > 0.4 else 0.99)
    return out * env(n, 0.002, dur * 0.9, 0.0, 0.03)

def saw_pad(hzs, dur):
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for hz in hzs:
        for det in (-0.12, 0.12):
            f = hz * 2 ** (det / 12)
            x += 2 * ((t * f) % 1) - 1
    # filtro paso bajo de un polo
    y = np.zeros(n); a = 0.06
    for i in range(1, n): y[i] = y[i - 1] + a * (x[i] - y[i - 1])
    return y / len(hzs) * env(n, 0.25, 10, 0.8, 0.3) * 0.35

def lead(hz, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(t / 0.15, 1)
    ph = 2 * np.pi * np.cumsum(hz * vib) / SR
    x = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)
    return x * env(n, 0.006, 0.25, 0.55, 0.03) * 0.28

# Acordes (semitonos desde A4): Am, F, C, G
chords = [(-12, [0, 3, 7]), (-16, [-4, 0, 3]), (-9, [-9, -5, -2]), (-14, [-2, 2, 5])]
for bar in range(bars):
    t0 = bar * 4 * beat
    root, tri = chords[(bar // 2) % 4] if bar >= 0 else chords[0]
    root, tri = chords[bar % 4] if False else chords[(bar // 2) % 4]
    # batería
    for b in range(4):
        tb = t0 + b * beat
        if b in (0, 2): add(kick(), tb, 0, 0.9)
        if b in (1, 3): add(snare(), tb, 0.05, 0.8)
        add(hat(), tb, 0.3, 0.8); add(hat(b == 3), tb + beat / 2, 0.3, 0.6)
    if bar % 2 == 1: add(kick(), t0 + 3.5 * beat, 0, 0.6)
    # bajo (corcheas con quinta)
    for k in range(8):
        n = root - 12 + (7 if k in (3, 7) else 0)
        add(pluck(note_hz(n), beat * 0.48, 0.3), t0 + k * beat / 2, -0.1, 0.55)
    # pad
    if bar % 2 == 0: add(saw_pad([note_hz(x - 12) for x in tri], 8 * beat), t0, 0, 0.8)
    # guitarra rítmica (rasgueo en 2 y 4)
    for b in (1, 3):
        for i, x in enumerate(tri):
            add(pluck(note_hz(x), beat * 0.9, 0.8), t0 + b * beat + i * 0.012, -0.35, 0.22)

# Melodía: compases 1–4 tranquila, 5–6 solo rápido en semicorcheas (el trozo "difícil"), 7–8 vuelve
pent = [0, 3, 5, 7, 10, 12, 15, 17, 19]
calm = [(0, 2), (3, 1), (5, 1), (7, 3), (5, 1), (3, 2), (0, 2), (-2, 2), (0, 4),
        (3, 2), (5, 1), (7, 1), (10, 2), (7, 2), (5, 4), (3, 4)]
t = 0.0
for n, d in calm:
    add(lead(note_hz(n), d * beat / 2 * 0.95), t, 0.25, 1.0); t += d * beat / 2
t = 4 * 4 * beat
run = [0, 3, 5, 7, 10, 7, 5, 3, 5, 7, 10, 12, 15, 12, 10, 7,
       12, 10, 7, 5, 7, 5, 3, 0, 3, 5, 7, 10, 12, 15, 17, 15]
for n in run:
    add(lead(note_hz(n), beat / 4 * 0.9), t, 0.25, 1.0); t += beat / 4
t = 6 * 4 * beat
for n, d in [(12, 2), (10, 2), (7, 4), (5, 2), (3, 2), (0, 4), (0, 8)]:
    add(lead(note_hz(n), d * beat / 2 * 0.95), t, 0.25, 1.0); t += d * beat / 2
# final: acorde de Am
add(saw_pad([note_hz(x - 12) for x in [0, 3, 7]], 1.6), bars * 4 * beat, 0, 0.9)
add(kick(), bars * 4 * beat, 0, 0.9)

# reverb muy simple (ecos) y normalizar
for dly, g in [(0.031, 0.18), (0.053, 0.13), (0.089, 0.09), (0.127, 0.06)]:
    k = int(dly * SR)
    L[k:] += R[:-k] * g; R[k:] += L[:-k] * g
peak = max(np.abs(L).max(), np.abs(R).max())
L /= peak * 1.12; R /= peak * 1.12
data = (np.stack([L, R], 1) * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
print('duración', round(total, 2), 's')
