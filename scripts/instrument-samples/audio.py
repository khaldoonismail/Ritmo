"""Shared helpers: decode with ffmpeg, measure pitch (YIN), level, brightness."""
import subprocess
import numpy as np

SR = 44100


def load(path, channel=None):
    """Mono float32 at 44.1 kHz. channel: None = mix, 0/1 = take one side."""
    af = ["-ac", "1"] if channel is None else ["-af", f"pan=mono|c0=c{channel}"]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, *af, "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def db(x):
    return 20 * np.log10(max(float(x), 1e-9))


def onset(x, thresh_db=-45):
    """First sample above thresh (relative to the peak)."""
    peak = np.max(np.abs(x))
    idx = np.where(np.abs(x) > peak * 10 ** (thresh_db / 20))[0]
    return int(idx[0]) if len(idx) else 0


def yin(frame, fmin, fmax, sr=SR):
    n = len(frame)
    maxlag = int(sr / fmin)
    minlag = int(sr / fmax)
    if maxlag >= n // 2:
        maxlag = n // 2 - 1
    x = frame - frame.mean()
    # difference function via FFT autocorrelation
    w = n - maxlag
    d = np.zeros(maxlag + 1)
    x0 = x[:w]
    e0 = np.sum(x0 * x0)
    cs = np.concatenate([[0], np.cumsum(x * x)])
    f = np.fft.rfft(x, 2 * n)
    g = np.fft.rfft(x0[::-1], 2 * n)
    corr = np.fft.irfft(f * g)[w - 1: w - 1 + maxlag + 1]
    for tau in range(1, maxlag + 1):
        et = cs[tau + w] - cs[tau]
        d[tau] = e0 + et - 2 * corr[tau]
    cmnd = np.ones_like(d)
    run = np.cumsum(d[1:])
    cmnd[1:] = d[1:] * np.arange(1, maxlag + 1) / np.maximum(run, 1e-12)
    cand = np.where(cmnd[minlag:] < 0.15)[0]
    if len(cand) == 0:
        tau = minlag + int(np.argmin(cmnd[minlag:]))
    else:
        tau = minlag + int(cand[0])
        while tau + 1 <= maxlag and cmnd[tau + 1] < cmnd[tau]:
            tau += 1
    # parabolic interpolation
    if 1 <= tau < maxlag:
        a, b, c = cmnd[tau - 1], cmnd[tau], cmnd[tau + 1]
        den = a - 2 * b + c
        shift = 0.5 * (a - c) / den if den != 0 else 0
    else:
        shift = 0
    return sr / (tau + shift), float(cmnd[tau])


def pitch(x, expected_midi, start=0.08, length=0.5, sr=SR):
    """Median f0 (as fractional MIDI) over several frames after the attack, near expected_midi."""
    f_exp = 440 * 2 ** ((expected_midi - 69) / 12)
    fmin, fmax = f_exp / 1.6, f_exp * 1.6
    o = onset(x)
    win = max(2048, int(sr / fmin * 6))
    res = []
    t = o + int(start * sr)
    end = min(len(x) - win, o + int((start + length) * sr))
    while t < end:
        f, q = yin(x[t:t + win], fmin, fmax)
        if q < 0.3:
            res.append(69 + 12 * np.log2(f / 440))
        t += win // 2
    if not res:
        return None, 0
    res = np.array(res)
    return float(np.median(res)), float(np.std(res) * 100)


def centroid(x, sr=SR, start=0, length=0.15):
    o = onset(x)
    seg = x[o + int(start * sr): o + int((start + length) * sr)]
    if len(seg) < 256:
        return 0.0
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    fr = np.fft.rfftfreq(len(seg), 1 / sr)
    return float(np.sum(fr * spec) / max(np.sum(spec), 1e-12))


def low_ratio(x, cutoff=250, sr=SR, length=0.3):
    o = onset(x)
    seg = x[o: o + int(length * sr)]
    spec = np.abs(np.fft.rfft(seg)) ** 2
    fr = np.fft.rfftfreq(len(seg), 1 / sr)
    return float(np.sum(spec[fr < cutoff]) / max(np.sum(spec), 1e-12))


def tail_len(x, thresh_db=-50, sr=SR):
    """Seconds from onset until the level stays below thresh (relative to peak)."""
    o = onset(x)
    env = np.abs(x[o:])
    peak = env.max()
    above = np.where(env > peak * 10 ** (thresh_db / 20))[0]
    return (above[-1] if len(above) else 0) / sr


def noise_floor_db(x, sr=SR):
    """Level of the quietest 50 ms before the onset, or of the last 50 ms."""
    o = onset(x)
    seg = x[max(0, o - int(0.05 * sr)): o] if o > int(0.02 * sr) else x[-int(0.05 * sr):]
    return db(np.sqrt(np.mean(seg ** 2)) if len(seg) else 0)


def spec_pitch(x, midi, start=0.05, length=0.6, sr=SR, search_cents=70):
    """Fundamental near `midi` from the spectrum (works for bars and bells too):
    the strongest peak within ±search_cents of the note, interpolated. Returns
    (fractional MIDI, peak prominence vs. the median of the search band)."""
    o = onset(x)
    seg = x[o + int(start * sr): o + int((start + length) * sr)]
    if len(seg) < 2048:
        seg = x[o: o + 2048]
    seg = seg * np.hanning(len(seg))
    N = 1 << 19
    sp = np.abs(np.fft.rfft(seg, N))
    fr = np.fft.rfftfreq(N, 1 / sr)
    f0 = 440 * 2 ** ((midi - 69) / 12)
    lo, hi = f0 * 2 ** (-search_cents / 1200), f0 * 2 ** (search_cents / 1200)
    band = np.where((fr >= lo) & (fr <= hi))[0]
    k = band[np.argmax(sp[band])]
    a, b, c = np.log(sp[k - 1] + 1e-12), np.log(sp[k] + 1e-12), np.log(sp[k + 1] + 1e-12)
    shift = 0.5 * (a - c) / (a - 2 * b + c) if (a - 2 * b + c) != 0 else 0
    f = (k + shift) * sr / N
    wide = np.where((fr >= f0 / 1.5) & (fr <= f0 * 1.5))[0]
    prom = sp[k] / max(np.median(sp[wide]), 1e-12)
    return 69 + 12 * np.log2(f / 440), float(prom)


def highpass(x, hz, sr=SR):
    from scipy.signal import butter, sosfiltfilt
    sos = butter(4, hz, "highpass", fs=sr, output="sos")
    return sosfiltfilt(sos, x).astype(np.float32)
