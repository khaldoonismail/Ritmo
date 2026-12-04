# Instrument samples

How `public/sounds/instruments/v1/` and `lib/sampleSets.ts` were made (5 December 2026).
Credits and licences: `public/sounds/instruments/CREDITS.md`.

1. `python3 -I download.py DL` fetches the sources listed in it (VCSL and VSCO 2 CE
   from GitHub, CC0 Freesound previews after checking each page says CC0, and the
   FluidR3 SoundFont's Debian package). It writes `DL/manifest.json` (kept here as
   `sources.json`).
2. Unpack the .deb (`ar x`, then `tar xf data.tar.*`) and run
   `sf2extract.py FluidR3_GM.sf2 DL/fluid/out 24,104,107,116` (guitar, sitar, koto, taiko).
3. `build.py DL OUT_DIR lib/sampleSets.ts measurements.json` (needs numpy, scipy and
   ffmpeg) cuts, levels and encodes every file, then measures each one again
   (pitch on the encoded MP3) and writes the manifest the games read.
4. `credits.py` (from the project root) writes `public/sounds/instruments/CREDITS.md`.

`npm run check:instrument-samples` re-checks files, licences, credits and tuning.
New files go in a new folder (`v2`) so browsers' year-long cache never serves old ones.
