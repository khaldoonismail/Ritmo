"""Extracts the samples of chosen presets from a SoundFont 2 file as WAVs.

usage: sf2extract.py FILE.sf2 OUTDIR prog[,prog...]
Writes OUTDIR/<prog>/<sampleName>.wav plus OUTDIR/<prog>/zones.json
(key range, root key, pitch correction, sample rate, per zone).
"""
import json, os, struct, sys, wave

path, out, progs = sys.argv[1], sys.argv[2], [int(p) for p in sys.argv[3].split(",")]
data = open(path, "rb").read()

def chunks(buf, start, end):
    i = start
    while i < end:
        cid, size = buf[i:i + 4], struct.unpack("<I", buf[i + 4:i + 8])[0]
        yield cid, i + 8, size
        i += 8 + size + (size & 1)

lists = {}
for cid, off, size in chunks(data, 12, len(data)):
    if cid == b"LIST":
        lists[data[off:off + 4]] = (off + 4, off + size)
smpl = None
for cid, off, size in chunks(data, *lists[b"sdta"]):
    if cid == b"smpl":
        smpl = (off, size)
pd = {cid.decode(): data[off:off + size] for cid, off, size in chunks(data, *lists[b"pdta"])}

def recs(name, fmt):
    sz = struct.calcsize(fmt)
    b = pd[name]
    return [struct.unpack(fmt, b[i:i + sz]) for i in range(0, len(b), sz)]

phdr = recs("phdr", "<20sHHHIII")
pbag = recs("pbag", "<HH")
pgen = recs("pgen", "<Hh")
inst = recs("inst", "<20sH")
ibag = recs("ibag", "<HH")
igen = recs("igen", "<Hh")
shdr = recs("shdr", "<20sIIIIIBbHH")

def gens(genlist, a, b):
    g = {}
    for oper, amt in genlist[a:b]:
        g[oper] = amt
    return g

def rng(v):
    v &= 0xFFFF
    return (v & 0xFF, v >> 8)

for prog in progs:
    pi = next(i for i, p in enumerate(phdr[:-1]) if p[2] == 0 and p[1] == prog)
    pname = phdr[pi][0].split(b"\0")[0].decode()
    dest = os.path.join(out, str(prog))
    os.makedirs(dest, exist_ok=True)
    zones = []
    for z in range(phdr[pi][3], phdr[pi + 1][3]):
        pg = gens(pgen, pbag[z][0], pbag[z + 1][0])
        if 41 not in pg:
            continue
        ii = pg[41]
        pkr = rng(pg[43]) if 43 in pg else (0, 127)
        for iz in range(inst[ii][1], inst[ii + 1][1]):
            g = gens(igen, ibag[iz][0], ibag[iz + 1][0])
            if 53 not in g:
                continue
            kr = rng(g[43]) if 43 in g else (0, 127)
            lo, hi = max(kr[0], pkr[0]), min(kr[1], pkr[1])
            if lo > hi:
                continue
            vr = rng(g[44]) if 44 in g else (0, 127)
            s = shdr[g[53]]
            name = s[0].split(b"\0")[0].decode(errors="replace").strip()
            start, end, ls, le, rate, root, corr, stype = s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[9]
            if 58 in g and g[58] >= 0:
                root = g[58]
            fn = f"{g[53]}_{name.replace('/', '_').replace(' ', '_')}.wav"
            f = os.path.join(dest, fn)
            if not os.path.exists(f):
                raw = data[smpl[0] + 2 * start: smpl[0] + 2 * end]
                w = wave.open(f, "wb")
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(raw); w.close()
            zones.append({"file": fn, "keys": [lo, hi], "vel": list(vr), "root": root, "corr_cents": corr,
                          "fine": g.get(52, 0), "coarse": g.get(51, 0), "rate": rate, "type": stype, "loop": [ls - start, le - start], "frames": end - start, "mode": g.get(54, 0)})
    json.dump({"preset": pname, "zones": zones}, open(os.path.join(dest, "zones.json"), "w"), indent=1)
    print(prog, pname, len(zones), "zones")
