# Class Mode orchestra: credits and licence

Every file in this folder comes from **VSCO 2 Community Edition** (Versilian Studios Chamber
Orchestra 2, Community Edition) by Versilian Studios, recorded by Sam Gossner and Simon Dalzell:
<https://github.com/sgossner/VSCO-2-CE>

Licence: **CC0 1.0 Universal** (public domain dedication), read in the repository's LICENSE file on
17 December 2026: <https://creativecommons.org/publicdomain/zero/1.0/>. CC0 asks for nothing; we
credit the authors anyway. They do not endorse Ritmo. No Philharmonia samples are used.

| Folder | Instrument | VSCO 2 CE source |
|---|---|---|
| violin | solo violin, bowed with vibrato | Strings/Solo Violin/Arco Vib (forte) |
| cello | cello section, bowed with vibrato | Strings/Cello Section/susvib |
| pizz | cello section, plucked; G1 is a solo double bass | Strings/Cello Section/pizzT; Strings/Solo Contrabass/Pizz |
| flute | flute, no vibrato | Woodwinds/Flute/susNV |
| clarinet | clarinet | Woodwinds/Clarinet/susLong |
| trumpet | trumpet | Brass/Trumpet/sus |
| horn | French horn | Brass/F Horn/sus |
| harp | harp | Strings/Harp |
| xylophone | xylophone | Percussion/Xylo (ff, far) |
| glockenspiel | glockenspiel | Percussion/Glock |
| timpani | timpani: low.mp3 is Timpani2, high.mp3 is Timpani5 | Percussion/Timpani (hits) |

## Changes made for Ritmo

scripts/orchestra-samples/ makes every file (build.sh, samples.txt):

- a few notes per instrument, 3 to 5 semitones apart; the game re-pitches the nearest one;
- files are named by the note they really sound (several VSCO folders name notes an octave lower);
- each cut from just before its attack, shortened with a fade-out, mixed down to mono;
- loudness evened out within each instrument, peaks at or below -1 dBFS;
- 64 kbps mono MP3, 76 files, 2 MB (the cello notes are 8 s long, for chords held under a whole tune);
- at most 2 semitones of re-pitching per note, except the xylophone and glockenspiel (VSCO and VCSL record them on C and G only: up to 3);
- each note's pitch measured; Class Mode corrects it at playback, so every note is in tune.
