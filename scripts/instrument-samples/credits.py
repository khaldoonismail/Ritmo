"""Writes public/sounds/instruments/CREDITS.md from the build's records.

usage: credits.py  (run from the project root after build.py)
"""
import json

m = json.load(open("scripts/instrument-samples/measurements.json"))
src = {x["path"]: x for x in json.load(open("scripts/instrument-samples/sources.json"))}

def origin(s):
    """'vcsl/...' / 'vsco/...' / 'freesound/123.mp3 @ ...' / 'FluidR3...' -> a readable source with a link."""
    if s.startswith("FluidR3"):
        return f"FluidR3_GM SoundFont ({s.split('FluidR3_GM.sf2 ', 1)[1]})"
    lib, rest = s.split("/", 1)
    path, _, note = rest.partition(" @ ")
    extra = f", from {note}" if note else ""
    if lib == "vcsl":
        return f"VCSL `{path}`{extra}"
    if lib == "fluid":
        return f"FluidR3_GM SoundFont (preset 116, Taiko Drum, sample `{path.split('/')[-1]}`)"
    if lib == "vsco":
        return f"VSCO 2 CE `{path}`{extra}"
    f = src[path]
    return f"Freesound [{f['title'].split(' by ')[0]}]({f['url']}) by {f['author']}{extra}"

out = ["# Instrument samples: credits and licences", "",
"Every instrument recording Ritmo plays (Rhythm Voyage's drums and backing band, Rainbow Stage's",
"instruments) comes from one of these sources. No file is under a NonCommercial licence, and nothing",
"comes from the YouTube Audio Library. Each licence was read on its source page on 5 December 2026.", "",
"| Source | Author | Licence | Link |", "|---|---|---|---|",
"| Versilian Community Sample Library (VCSL) | Versilian Studios (Sam Gossner) and contributors | CC0 1.0 (public domain dedication) | <https://github.com/sgossner/VCSL> |",
"| VSCO 2 Community Edition | Versilian Studios (Sam Gossner) | CC0 1.0 | <https://github.com/sgossner/VSCO-2-CE> |",
"| Freesound (the sounds listed below, each marked \"Creative Commons 0\" on its page) | named per sound | CC0 1.0 | <https://freesound.org> |",
"| FluidR3_GM SoundFont | Frank Wen; packaging by Toby Smithe | MIT (notice below) | Debian package `fluid-soundfont-gm` 3.1-5.3, <https://deb.debian.org/debian/pool/main/f/fluid-soundfont/> |", "",
"CC0 asks for nothing; we credit everyone anyway. The authors do not endorse Ritmo.", "",
"## Changes made for Ritmo", "",
"`scripts/instrument-samples/` holds the scripts that made every file (download.py, sf2extract.py, build.py):", "",
"- each sound cut from just before its attack, shortened with a fade-out, mixed down to mono;",
"- loudness evened out (the same level over each sound's first moments), peaks kept below -1 dBFS;",
"- the finger snaps high-passed at 400 Hz (the recording has low rumble);",
"- the FluidR3 notes (guitar, koto, sitar, taiko) rendered from the SoundFont's samples with its own loop points and a natural decay;",
"- encoded as 64 kbps mono MP3 (1.6 MB for all 100 files);",
"- every tuned note's pitch measured on the encoded file (scripts/instrument-samples/measurements.json); the games correct it at playback, so every note is exact equal temperament (A4 = 440 Hz).", "",
"The surdo's higher drum is the same recording played a minor third higher. Some instruments stand in for ones with no free recording: hand chimes for handbells, a soft-mallet marimba for Boomwhackers, a tambourine's jingles for the riq's, an agogô bell for the West African iron bell, a plucked psaltery for the qanun, sitar strings for the tanpura.", "",
"## Every file", ""]
for inst, notes in m["tuned"].items():
    out.append(f"### {inst}")
    out.append("")
    for n in notes:
        out.append(f"- `{n['file']}` (MIDI {n['midi']}, measured {n['cents']:+.1f} cents): {origin(n['source'])}")
    out.append("")
for inst, hits in m["perc"].items():
    out.append(f"### {inst}")
    out.append("")
    for h in hits:
        out.append(f"- `{h['file']}`: {origin(h['source'])}")
    out.append("")
out += ["## FluidR3_GM licence (MIT)", "",
"The guitar, koto, sitar and taiko recordings come from the FluidR3_GM SoundFont:", "",
"```",
"Copyright (c) 2000-2002, 2008 Frank Wen <getfrank@gmail.com>",
"Copyright (c) 2008 Toby Smithe",
"",
"Permission is hereby granted, free of charge, to any person obtaining a copy",
"of this software and associated documentation files (the \"Software\"), to deal",
"in the Software without restriction, including without limitation the rights",
"to use, copy, modify, merge, publish, distribute, sublicense, and/or sell",
"copies of the Software, and to permit persons to whom the Software is",
"furnished to do so, subject to the following conditions:",
"",
"The above copyright notice and this permission notice shall be included in",
"all copies or substantial portions of the Software.",
"",
"THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR",
"IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,",
"FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE",
"AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER",
"LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,",
"OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE",
"SOFTWARE.",
"```", ""]
open("public/sounds/instruments/CREDITS.md", "w").write("\n".join(out))
print("wrote", len(out), "lines")
