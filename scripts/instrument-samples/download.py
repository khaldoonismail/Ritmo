"""Downloads every approved source file into DL_DIR (one folder per library).

usage: python3 -I download.py DL_DIR
Refuses any Freesound sound whose page doesn't say "Creative Commons 0".
"""
import json, os, re, subprocess, sys, urllib.parse

ROOT = sys.argv[1]
os.makedirs(ROOT, exist_ok=True)

VCSL = "https://raw.githubusercontent.com/sgossner/VCSL/master/"
VSCO = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/"

paths = [l.rstrip().rsplit(" ", 1)[0] for l in open(os.path.join(os.path.dirname(__file__), "vcsl_paths.txt"))]
want = [
    r"Darbuka/", r"Frame Drum/HDrum[LS]_(Hit|Hand)_v", r"Tambourine 1/Tamb1_Hit", r"Claves/Claves1_Hit",
    r"Agogo Bells/Agogo_", r"Bass Drum 1/BDrumNew_hit_v[35]_rr1", r"Snare Drum, Modern 1/Snare2_HitSN_v5_rr1",
    r"Snare Drum, Modern 1/Snare2_stick_v1_rr1", r"Hi-Hat Cymbal/HiHat_HitC_v[23]_rr1", r"Tom 1/Mallet/TomH_HitM_v3_rr1",
    r"Claps/", r"Hand Chimes/", r"Glockenspiel/glock_medium", r"Xylophone/Medium Mallets/.*_ff_",
    r"Marimba/Marimba_hit_Outrigger_(B4|C4|G4|F5|C6|F3|G2|B2)_soft", r"Soprano Recorder/Sustain/", r"Psaltery, Bowed and Plucked/Pluck/",
    r"Balafon/Soft Mallet/.*_vl2_", r"Cowbells/Cowbell1_Normal_v3", r"Tom 1/TomH_rimS_v2_rr1", r"Frame Drum/HDrum[LS]_HitMuted_v3_rr1",
]
vcsl = [p for p in paths if any(re.search(w, p) for w in want)]

tree = json.loads(subprocess.run(["curl", "-s", "https://api.github.com/repos/sgossner/VSCO-2-CE/git/trees/master?recursive=1"], capture_output=True, text=True).stdout)["tree"]
vsco = [x["path"] for x in tree if "Solo Contrabass/Pizz" in x["path"] and ("_v1_rr1" in x["path"] or "_v3_rr1" in x["path"])]

FREESOUND = [
    ("Sassaby", 533095), ("Sassaby", 533094), ("Sassaby", 533089), ("Sassaby", 511275),
    ("mmiron", 130419), ("mmiron", 130420), ("mmiron", 130421), ("mmiron", 130422), ("mmiron", 130423), ("mmiron", 130424),
    ("mmiron", 130425), ("mmiron", 130426), ("mmiron", 130427), ("mmiron", 130428), ("mmiron", 130429), ("mmiron", 130430),
    ("barisbozkurt", 140291), ("DSISStudios", 386718), ("brettrader", 683044),
]

def get(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    subprocess.run(["curl", "-sfL", "-A", "Mozilla/5.0", "-o", dest, url], check=True)

manifest = []
for p in vcsl:
    d = os.path.join(ROOT, "vcsl", p)
    get(VCSL + urllib.parse.quote(p), d)
    manifest.append({"lib": "vcsl", "path": p, "url": VCSL + urllib.parse.quote(p), "licence": "CC0-1.0", "author": "Versilian Studios (Sam Gossner) and contributors"})
for p in vsco:
    d = os.path.join(ROOT, "vsco", p)
    get(VSCO + urllib.parse.quote(p), d)
    manifest.append({"lib": "vsco2ce", "path": p, "url": VSCO + urllib.parse.quote(p), "licence": "CC0-1.0", "author": "Versilian Studios (Sam Gossner)"})

for user, sid in FREESOUND:
    page_url = f"https://freesound.org/people/{user}/sounds/{sid}/"
    h = subprocess.run(["curl", "-sL", "-A", "Mozilla/5.0", page_url], capture_output=True, text=True).stdout
    lic = re.search(r'title="Go to the full license text" href="([^"]+)"[^>]*>([^<]+)', h)
    if not lic or lic.group(2).strip() != "Creative Commons 0":
        raise SystemExit(f"NOT CC0: {page_url} -> {lic and lic.group(2)}")
    title = re.search(r'<meta property="og:title" content="([^"]+)"', h)
    audio = re.search(r'<meta property="og:audio" content="([^"]+)"', h) or re.search(r'(https://cdn\.freesound\.org/previews/[^"]+-hq\.mp3)', h)
    if not audio:
        raise SystemExit(f"no preview for {page_url}")
    d = os.path.join(ROOT, "freesound", f"{sid}.mp3")
    src = re.sub(r"^https://freesound\.org(?=https://)", "", audio.group(1)).replace("-lq.mp3", "-hq.mp3")
    get(src, d)
    manifest.append({"lib": "freesound", "path": f"{sid}.mp3", "url": page_url, "file": src, "title": title.group(1) if title else "", "licence": "CC0-1.0", "author": user})

deb = os.path.join(ROOT, "fluid", "fluid-soundfont-gm_3.1-5.3_all.deb")
get("https://deb.debian.org/debian/pool/main/f/fluid-soundfont/fluid-soundfont-gm_3.1-5.3_all.deb", deb)
manifest.append({"lib": "fluidr3", "path": "FluidR3_GM.sf2", "url": "https://deb.debian.org/debian/pool/main/f/fluid-soundfont/fluid-soundfont-gm_3.1-5.3_all.deb", "licence": "MIT", "author": "Frank Wen (2000-2002, 2008), Toby Smithe (2008)"})

json.dump(manifest, open(os.path.join(ROOT, "manifest.json"), "w"), indent=1)
print(len(vcsl), "vcsl,", len(vsco), "vsco,", len(FREESOUND), "freesound, + FluidR3")
