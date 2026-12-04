"""Builds Ritmo's instrument samples from the downloaded sources.

usage: build.py DL_DIR OUT_DIR MANIFEST_TS REPORT_JSON

For every sample: decode, cut from just before the attack, shorten with a
fade, even out the loudness, encode as mono 64 kbps MP3, then decode the MP3
again and measure it (pitch for tuned notes, level, clipping, length). The
measured tuning (cents) goes into the TypeScript manifest so the games play
every note at exact equal-temperament pitch.
"""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
from audio import *

DL, OUT, MANIFEST_TS, REPORT = sys.argv[1:5]
V = os.path.join(DL, "vcsl")
VS = os.path.join(DL, "vsco")
FS = os.path.join(DL, "freesound")
FL = os.path.join(DL, "fluid", "out")

def vcsl(sub, f):
    import glob
    m = glob.glob(os.path.join(glob.escape(V), "**", glob.escape(sub), glob.escape(f)), recursive=True)
    if len(m) != 1:
        raise SystemExit(f"vcsl {sub}/{f}: {m}")
    return m[0]

def vsco(f):
    return os.path.join(VS, "Strings", "Solo Contrabass", "Pizz", f)

NOTE_NAMES = ["C", "Cs", "D", "Ds", "E", "F", "Fs", "G", "Gs", "A", "As", "B"]
def nname(m):
    return f"{NOTE_NAMES[m % 12]}{m // 12 - 1}"

# ---- sources ------------------------------------------------------------------------------
# Tuned instruments: (sounding MIDI, source, credit key). The sounding note was
# measured (VCSL and VSCO name notes an octave lower than scientific pitch).
REC = "Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain"
CHIME = "Idiophones/Struck Idiophones/Hand Chimes"
TUNED = {
    "recorder": dict(length=4.0, fade=1.2, src=[(72 + 2 * i, vcsl(REC, f"SopRecorder_Sus_{n}_rr1_Main.wav")) for i, n in enumerate(["C4", "D4", "E4", "F#4", "G#4", "A#4", "C5", "D5", "E5"])], lib="vcsl"),
    "xylophone": dict(length=1.6, fade=0.9, src=[(m, vcsl("Idiophones/Struck Idiophones/Xylophone/Medium Mallets", f"Xylo_Medium_{n}_ff_01_far.wav")) for m, n in [(67, "G3"), (72, "C4"), (79, "G4"), (84, "C5"), (91, "G5")]], lib="vcsl"),
    "glockenspiel": dict(length=2.6, fade=1.4, src=[(m, vcsl("Idiophones/Struck Idiophones/Glockenspiel", f"glock_medium_{n}_01.wav")) for m, n in [(79, "G4"), (84, "C5"), (91, "G5"), (96, "C6"), (103, "G6")]], lib="vcsl"),
    "handbells": dict(length=3.0, fade=1.5, src=[(60 + 2 * i, vcsl(CHIME, f"sus_{n}_r01_main.wav")) for i, n in enumerate(["C3", "D3", "E3", "F#3", "G#3", "A#3", "C4", "D4"])], lib="vcsl"),
    "marimba": dict(length=2.0, fade=1.0, src=[(m, vcsl("Idiophones/Struck Idiophones/Marimba", f"Marimba_hit_Outrigger_{n}_soft_01.wav")) for m, n in [(55, "G2"), (59, "B2"), (65, "F3"), (72, "C4"), (79, "G4")]], lib="vcsl"),
    "psaltery": dict(length=3.0, fade=1.4, src=[(m, vcsl("Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck", f)) for m, f in [
        (70, "BowedPsaltery_A#3_Main_Pluck_rr1.wav"), (72, "BowedPsaltery_C4_Main_Pluck_rr1.wav"), (74, "BowedPsaltery_D4_Main_Pluck_rr1.wav"),
        (76, "BowedPsaltery_E4_Main_Pluck_rr2.wav"), (78, "BowedPsaltery_F#4_Main_Pluck_rr1.wav"), (80, "BowedPsaltery_G#4_Main_Pluck_rr3.wav"),
        (82, "BowedPsaltery_A#4_Main_Pluck_rr1.wav"), (84, "BowedPsaltery_C5_Main_Pluck_rr1.wav"), (86, "BowedPsaltery_D5_Main_Pluck_rr1.wav"),
        (88, "BowedPsaltery_E5_Main_Pluck_rr1.wav"), (90, "BowedPsaltery_F#5_Main_Pluck_rr3.wav")]], lib="vcsl"),
    "balafon": dict(length=1.0, fade=0.5, src=[(m, vcsl("Idiophones/Struck Idiophones/Balafon/Soft Mallet", f)) for m, f in [
        (61, "EthnicXylo_softM_C#3_vl2_rr1_Mid.wav"), (72, "EthnicXylo_softM_C4_vl2_rr1_Mid.wav"), (77, "EthnicXylo_softM_F4_vl2_rr1_Mid.wav"),
        (84, "EthnicXylo_softM_C5_vl2_rr1_Mid.wav"), (89, "EthnicXylo_softM_F5_vl2_rr2_Mid.wav")]], lib="vcsl"),
    "bass": dict(length=2.0, fade=0.9, src=[(m, vsco(f"BKCtbss_Pizz_{n}_v1_rr1.wav")) for m, n in [
        (34, "A#0"), (36, "C1"), (38, "D1"), (42, "F#1"), (45, "A1"), (49, "C#2"), (52, "E2")]], lib="vsco2ce"),
}
# FluidR3 presets: rendered with the soundfont's own loop, then a natural decay.
SF = {
    "guitar": dict(prog=24, length=2.2, fade=0.8, decay=1.1, roots=[40, 45, 50, 55, 59, 64, 69, 76]),
    "koto": dict(prog=107, length=1.4, fade=0.6, decay=0.45, roots=[60, 66, 78]),
    "sitar": dict(prog=104, length=3.2, fade=1.2, decay=1.0, roots=[52, 55, 60]),
}
# Untuned: name -> (file, start seconds, length, channel)
PERC = {
    "darbuka": {"dum1": (vcsl("Membranophones/Struck Membranophones/Darbuka", "Darbuka_1_hit_vl2_rr1.wav"), None, 0.9), "dum2": (vcsl("Membranophones/Struck Membranophones/Darbuka", "Darbuka_1_hit_vl2_rr2.wav"), None, 0.9),
                "tak1": (vcsl("Membranophones/Struck Membranophones/Darbuka", "Darbuka_2_hit_vl2_rr1.wav"), None, 0.45), "tak2": (vcsl("Membranophones/Struck Membranophones/Darbuka", "Darbuka_3_hit_vl2_rr1.wav"), None, 0.45)},
    "daff": {"dum": (f"{FS}/140291.mp3", 0.10, 1.3), "tek": (f"{FS}/140291.mp3", 1.92, 0.7)},
    "riq": {"dum": (vcsl("Membranophones/Struck Membranophones/Frame Drum", "HDrumS_Hit_v3_rr1_Sum.wav"), None, 0.8), "tak": (vcsl("Idiophones/Struck Idiophones/Tambourine 1", "Tamb1_Hit_v2_rr1_Mid.wav"), None, 0.6)},
    "claves": {"hit1": (vcsl("Idiophones/Struck Idiophones/Claves", "Claves1_Hit_v3_rr1_Mid.wav"), None, 0.4), "hit2": (vcsl("Idiophones/Struck Idiophones/Claves", "Claves1_Hit_v2_rr1_Mid.wav"), None, 0.4)},
    "paila": {"low": (f"{FS}/533094.mp3", None, 0.9), "high": (f"{FS}/533095.mp3", None, 0.7), "rim": (f"{FS}/533089.mp3", None, 0.5)},
    "kit": {"kick": (vcsl("Membranophones/Struck Membranophones/Bass Drum 1", "BDrumNew_hit_v5_rr1_Sum.wav"), None, 0.8), "snare": (vcsl("Membranophones/Struck Membranophones/Snare Drum, Modern 1", "Snare2_HitSN_v5_rr1_Mid.wav"), None, 0.5),
            "hat": (vcsl("Idiophones/Struck Idiophones/Hi-Hat Cymbal", "HiHat_HitC_v3_rr1_Mid.wav"), None, 0.3)},
    "surdo": {"hit": (f"{FS}/511275.mp3", None, 1.4)},
    "taiko": {"don": (f"{FL}/116/423_Taiko_Drum(L).wav", None, 1.0), "ka": (vcsl("Membranophones/Struck Membranophones/Tom 1", "TomH_rimS_v2_rr1_Mid.wav"), None, 0.35)},
    "bell": {"low": (vcsl("Idiophones/Struck Idiophones/Agogo Bells", "Agogo_Low_v2_rr1_Mid.wav"), None, 1.0), "high": (vcsl("Idiophones/Struck Idiophones/Agogo Bells", "Agogo_High_v3_rr1_Mid.wav"), None, 0.8)},
    "tabla": {"tun": (f"{FS}/130419.mp3", None, 1.5), "na": (f"{FS}/130421.mp3", None, 0.6), "ke": (f"{FS}/130423.mp3", None, 0.08), "te": (f"{FS}/130429.mp3", None, 0.18)},
    "body": {"clap1": (vcsl("Idiophones/Struck Idiophones/Claps", "Clap_rr2.wav"), None, 0.35), "clap2": (vcsl("Idiophones/Struck Idiophones/Claps", "Clap_rr4.wav"), None, 0.35),
             "snap1": (f"{FS}/386718.mp3", "snap0", 0.22), "snap2": (f"{FS}/386718.mp3", "snap1", 0.22),  # high-passed at 400 Hz: the recording has low rumble
             "stomp": (f"{FS}/683044.mp3", None, 0.25), "drum": (vcsl("Membranophones/Struck Membranophones/Tom 1/Mallet", "TomH_HitM_v3_rr1_Mid.wav"), None, 0.7)},
}

# ---- processing -------------------------------------------------------------------------
def fade_out(x, fade):
    n = min(len(x), int(fade * SR))
    if n > 1:
        x[-n:] *= 0.5 * (1 + np.cos(np.linspace(0, np.pi, n)))
    return x

def cut(x, length, fade, pre=0.003):
    o = onset(x, -40)
    s = max(0, o - int(pre * SR))
    y = x[s: s + int(length * SR)].copy()
    y[: int(pre * SR)] *= np.linspace(0, 1, len(y[: int(pre * SR)]))  # no click at the start
    return fade_out(y, fade)

def level(y, tuned):
    o = onset(y, -40)
    win = y[o: o + int((0.3 if tuned else 0.12) * SR)]
    rms = np.sqrt(np.mean(win ** 2))
    g = 10 ** ((-18 if tuned else -14) / 20) / max(rms, 1e-9)
    g = min(g, 10 ** (-1 / 20) / max(np.max(np.abs(y)), 1e-9))  # peak never above -1 dBFS
    return y * g

def encode(y, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-codec:a", "libmp3lame", "-b:a", "64k", "-ar", str(SR), "-ac", "1", dest], input=pcm, check=True)

def snaps(path):
    """The two loudest separate finger snaps in the recording."""
    x = load(path)
    hop = 441
    env = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    e = 20 * np.log10(env + 1e-9)
    ons = []
    for i in range(1, len(e)):
        if e[i] > e.max() - 25 and e[i] - e[i - 1] > 8 and (not ons or i - ons[-1] > 15):
            ons.append(i)
    ons.sort(key=lambda i: -e[i])
    return x, [o * hop / SR for o in ons[:2]]

def render_sf(prog, root, length, decay):
    z = json.load(open(os.path.join(FL, str(prog), "zones.json")))
    at_root = [q for q in z["zones"] if q["root"] == root]
    zone = next((q for q in at_root if "(R)" not in q["file"]), at_root[0])  # one side of a stereo pair
    w = load(os.path.join(FL, str(prog), zone["file"]))
    ls, le = zone["loop"]
    n = int(length * SR)
    if zone["mode"] in (1, 3) and le - ls > 32 and len(w) < n:
        body = w[:le]
        loop = w[ls:le]
        reps = int(np.ceil((n - len(body)) / len(loop))) + 1
        y = np.concatenate([body] + [loop] * reps)[:n]
    elif zone["mode"] == 0 and le - ls > 32 and len(w) < n:  # sitar: no loop in the soundfont; ring on its last cycle
        loop = w[ls:le]
        reps = int(np.ceil((n - len(w)) / len(loop))) + 1
        y = np.concatenate([w] + [loop] * reps)[:n]
    else:
        y = w[:n].copy()
    t = np.arange(len(y)) / SR
    hold = min(len(w), le) / SR * 0.6
    env = np.where(t < hold, 1.0, np.exp(-(t - hold) / decay))
    return y * env, zone

report = {"tuned": {}, "perc": {}}
manifest = {}
for inst, spec in TUNED.items():
    notes = []
    for midi, path in spec["src"]:
        y = level(cut(load(path), spec["length"], spec["fade"]), True)
        dest = os.path.join(OUT, inst, nname(midi) + ".mp3")
        encode(y, dest)
        notes.append((midi, os.path.relpath(path, DL)))
    manifest[inst] = {"kind": "tuned", "notes": notes}
for inst, spec in SF.items():
    notes = []
    for root in spec["roots"]:
        y, zone = render_sf(spec["prog"], root, spec["length"], spec["decay"])
        y = level(cut(y, spec["length"], spec["fade"]), True)
        encode(y, os.path.join(OUT, inst, nname(root) + ".mp3"))
        notes.append((root, f"FluidR3_GM.sf2 preset {spec['prog']} sample {zone['file']}"))
    manifest[inst] = {"kind": "tuned", "notes": notes}
for inst, hits in PERC.items():
    names = []
    for name, (path, start, length) in hits.items():
        if isinstance(start, str) and start.startswith("snap"):
            x, ons = snaps(path)
            t = ons[int(start[4:])]
            x = x[max(0, int((t - 0.03) * SR)):]
            x = highpass(x, 400)
            src = f"{os.path.relpath(path, DL)} @ {t:.2f}s, high-passed at 400 Hz"
        else:
            x = load(path)
            if start is not None:
                x = x[int(start * SR):]
            src = os.path.relpath(path, DL) + (f" @ {start:.2f}s" if start else "")
        y = level(cut(x, length, length * 0.45), False)
        encode(y, os.path.join(OUT, inst, name + ".mp3"))
        names.append((name, src))
    manifest[inst] = {"kind": "perc", "hits": names}

# ---- measure what was written -----------------------------------------------------------
problems = []
for inst, m in manifest.items():
    if m["kind"] == "tuned":
        out = []
        for midi, src in m["notes"]:
            f = os.path.join(OUT, inst, nname(midi) + ".mp3")
            y = load(f)
            if inst == "bass":
                # A plucked double bass has a weak, wandering fundamental: measure
                # the 2nd-4th harmonics instead (median), over the first second.
                hs = [spec_pitch(y, midi + 12 * np.log2(h), length=1.0) for h in (2, 3, 4)]
                p = midi + float(np.median([q - midi - 12 * np.log2(h) for (q, _), h in zip(hs, (2, 3, 4))]))
                prom = max(pr for _, pr in hs)
            else:
                p, prom = spec_pitch(y, midi, length=min(0.6, len(y) / SR - 0.1))
            yp, sd = pitch(y, midi, start=0.05, length=0.4)
            cents = round(100 * (p - midi), 1)
            if prom < 8:
                problems.append(f"{inst} {nname(midi)}: weak fundamental (prominence {prom:.1f})")
            if inst != "bass" and yp is not None and sd < 15 and abs(100 * (yp - p)) > 15:
                problems.append(f"{inst} {nname(midi)}: spectrum {cents}c vs YIN {100 * (yp - midi):.1f}c")
            pk = db(np.max(np.abs(y)))
            out.append({"midi": midi, "file": f"{inst}/{nname(midi)}.mp3", "cents": cents, "yin_cents": None if yp is None else round(100 * (yp - midi), 1), "prominence": round(prom, 1), "peak_db": round(pk, 1),
                        "seconds": round(len(y) / SR, 2), "bytes": os.path.getsize(f), "source": src})
            if abs(cents) > 35:
                problems.append(f"{inst} {nname(midi)}: pitch {cents}")
            if pk > -0.5:
                problems.append(f"{inst} {nname(midi)}: peak {pk:.1f} dB")
        report["tuned"][inst] = out
    else:
        out = []
        for name, src in m["hits"]:
            f = os.path.join(OUT, inst, name + ".mp3")
            y = load(f)
            pk = db(np.max(np.abs(y)))
            o = onset(y, -40) / SR
            out.append({"name": name, "file": f"{inst}/{name}.mp3", "peak_db": round(pk, 1), "onset_ms": round(o * 1000, 1), "seconds": round(len(y) / SR, 2),
                        "centroid": round(centroid(y)), "low": round(low_ratio(y), 2), "bytes": os.path.getsize(f), "source": src})
            if pk > -0.5:
                problems.append(f"{inst} {name}: peak {pk:.1f} dB")
        report["perc"][inst] = out
json.dump(report, open(REPORT, "w"), indent=1)

# ---- TypeScript manifest ----------------------------------------------------------------
lines = [
    "// GENERATED by scripts/instrument-samples/build.py — do not edit by hand.",
    "// Every tuned note's measured tuning (cents from equal temperament, A4 = 440 Hz),",
    "// measured on the encoded MP3; playback corrects it. See public/sounds/instruments/CREDITS.md.",
    "",
    "export const INSTRUMENT_SAMPLE_DIR = \"/sounds/instruments/v1\";",
    "",
    "export interface TunedSet { kind: \"tuned\"; notes: readonly { midi: number; file: string; cents: number }[] }",
    "export interface HitSet { kind: \"perc\"; hits: Readonly<Record<string, string>> }",
    "",
    "export const SAMPLE_SETS = {",
]
for inst, m in manifest.items():
    if m["kind"] == "tuned":
        notes = ", ".join(f"{{ midi: {n['midi']}, file: \"{n['file']}\", cents: {n['cents'] if n['cents'] is not None else 0} }}" for n in report["tuned"][inst])
        lines.append(f"  {inst}: {{ kind: \"tuned\", notes: [{notes}] }},")
    else:
        hits = ", ".join(f"{h['name']}: \"{h['file']}\"" for h in report["perc"][inst])
        lines.append(f"  {inst}: {{ kind: \"perc\", hits: {{ {hits} }} }},")
lines += ["} as const satisfies Record<string, TunedSet | HitSet>;", "", "export type SampleSetId = keyof typeof SAMPLE_SETS;", ""]
open(MANIFEST_TS, "w").write("\n".join(lines))

total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs if f.endswith(".mp3"))
print(f"{sum(len(v) for v in report['tuned'].values())} tuned notes, {sum(len(v) for v in report['perc'].values())} hits, {total/1024:.0f} KB")
print("PROBLEMS:" if problems else "no problems", *problems, sep="\n  ")
