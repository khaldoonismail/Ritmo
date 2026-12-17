#!/usr/bin/env bash
# Rebuilds public/sounds/orchestra/v1 (Class Mode's orchestra) from VSCO 2 CE.
#   scripts/orchestra-samples/build.sh /path/to/VSCO-2-CE
# Get the source first (only the files in samples.txt are needed):
#   git clone --filter=blob:none --no-checkout https://github.com/sgossner/VSCO-2-CE
#   cd VSCO-2-CE && cut -d'|' -f2 ../samples.txt | tr '\n' '\0' | xargs -0 git checkout HEAD --
# samples.txt: instrument|source file|sounding MIDI note|measured cents|sus or perc|seconds kept
# The cents were measured with tune.js (sustained notes, YIN over 20 windows) or
# peak.js (bars and bells, strongest spectral peak); class-mode.html corrects them.
# Needs ffmpeg (with libmp3lame) and node.
set -euo pipefail
SRC=$1; HERE=$(cd "$(dirname "$0")" && pwd); OUT=$HERE/../../public/sounds/orchestra/v1; TMP=$(mktemp -d)
cd "$SRC"; : > "$TMP/stats"
while IFS='|' read -r k f mid c kind L; do
  ffmpeg -v error -i "$f" -ac 1 -ar 44100 -f f32le -y "$TMP/$k-$mid.raw" </dev/null
  echo "$k $mid $(node "$HERE/cut.js" stats "$TMP/$k-$mid.raw" "$L" "$kind")" >> "$TMP/stats"
done < "$HERE/samples.txt"
# Same loudness over each note's first 0.45 s within an instrument: as loud as
# possible with every peak at or below 0.89 (-1 dBFS), at most 0.12 RMS.
awk '{t=.89*$3/$4; if(!($1 in T)||t<T[$1])T[$1]=t} END{for(k in T)print k,(T[k]>.12?.12:T[k])}' "$TMP/stats" > "$TMP/target"
while IFS='|' read -r k f mid c kind L; do
  r=$(awk -v k="$k" -v m="$mid" '$1==k&&$2==m{print $3}' "$TMP/stats"); t=$(awk -v k="$k" '$1==k{print $2}' "$TMP/target")
  case $mid in low|high) name=$mid;; *) name=$(awk -v m="$mid" 'BEGIN{split("C Cs D Ds E F Fs G Gs A As B",N," ");print N[m%12+1] int(m/12)-1}');; esac
  mkdir -p "$OUT/$k"; node "$HERE/cut.js" write "$TMP/$k-$mid.raw" "$L" "$kind" "$(awk -v t="$t" -v r="$r" 'BEGIN{print t/r}')" "$TMP/o.raw"
  ffmpeg -v error -f f32le -ar 44100 -ac 1 -i "$TMP/o.raw" -c:a libmp3lame -b:a 64k -ac 1 -ar 44100 -y "$OUT/$k/$name.mp3" </dev/null
done < "$HERE/samples.txt"
rm -rf "$TMP"
