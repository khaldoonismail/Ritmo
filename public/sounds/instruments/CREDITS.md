# Instrument samples: credits and licences

Every instrument recording Ritmo plays (Rhythm Voyage's drums and backing band, Rainbow Stage's
instruments) comes from one of these sources. No file is under a NonCommercial licence, and nothing
comes from the YouTube Audio Library. Each licence was read on its source page on 5 December 2026.

| Source | Author | Licence | Link |
|---|---|---|---|
| Versilian Community Sample Library (VCSL) | Versilian Studios (Sam Gossner) and contributors | CC0 1.0 (public domain dedication) | <https://github.com/sgossner/VCSL> |
| VSCO 2 Community Edition | Versilian Studios (Sam Gossner) | CC0 1.0 | <https://github.com/sgossner/VSCO-2-CE> |
| Freesound (the sounds listed below, each marked "Creative Commons 0" on its page) | named per sound | CC0 1.0 | <https://freesound.org> |
| FluidR3_GM SoundFont | Frank Wen; packaging by Toby Smithe | MIT (notice below) | Debian package `fluid-soundfont-gm` 3.1-5.3, <https://deb.debian.org/debian/pool/main/f/fluid-soundfont/> |

CC0 asks for nothing; we credit everyone anyway. The authors do not endorse Ritmo.

## Changes made for Ritmo

`scripts/instrument-samples/` holds the scripts that made every file (download.py, sf2extract.py, build.py):

- each sound cut from just before its attack, shortened with a fade-out, mixed down to mono;
- loudness evened out (the same level over each sound's first moments), peaks kept below -1 dBFS;
- the finger snaps high-passed at 400 Hz (the recording has low rumble);
- the FluidR3 notes (guitar, koto, sitar, taiko) rendered from the SoundFont's samples with its own loop points and a natural decay;
- encoded as 64 kbps mono MP3 (1.6 MB for all 100 files);
- every tuned note's pitch measured on the encoded file (scripts/instrument-samples/measurements.json); the games correct it at playback, so every note is exact equal temperament (A4 = 440 Hz).

The surdo's higher drum is the same recording played a minor third higher. Some instruments stand in for ones with no free recording: hand chimes for handbells, a soft-mallet marimba for Boomwhackers, a tambourine's jingles for the riq's, an agogô bell for the West African iron bell, a plucked psaltery for the qanun, sitar strings for the tanpura.

## Every file

### recorder

- `recorder/C5.mp3` (MIDI 72, measured -1.9 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_C4_rr1_Main.wav`
- `recorder/D5.mp3` (MIDI 74, measured +2.2 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_D4_rr1_Main.wav`
- `recorder/E5.mp3` (MIDI 76, measured +6.4 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_E4_rr1_Main.wav`
- `recorder/Fs5.mp3` (MIDI 78, measured +8.8 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_F#4_rr1_Main.wav`
- `recorder/Gs5.mp3` (MIDI 80, measured +1.9 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_G#4_rr1_Main.wav`
- `recorder/As5.mp3` (MIDI 82, measured +7.7 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_A#4_rr1_Main.wav`
- `recorder/C6.mp3` (MIDI 84, measured +0.9 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_C5_rr1_Main.wav`
- `recorder/D6.mp3` (MIDI 86, measured +2.4 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_D5_rr1_Main.wav`
- `recorder/E6.mp3` (MIDI 88, measured +0.9 cents): VCSL `Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_E5_rr1_Main.wav`

### xylophone

- `xylophone/G4.mp3` (MIDI 67, measured +12.7 cents): VCSL `Idiophones/Struck Idiophones/Xylophone/Medium Mallets/Xylo_Medium_G3_ff_01_far.wav`
- `xylophone/C5.mp3` (MIDI 72, measured +12.2 cents): VCSL `Idiophones/Struck Idiophones/Xylophone/Medium Mallets/Xylo_Medium_C4_ff_01_far.wav`
- `xylophone/G5.mp3` (MIDI 79, measured +13.7 cents): VCSL `Idiophones/Struck Idiophones/Xylophone/Medium Mallets/Xylo_Medium_G4_ff_01_far.wav`
- `xylophone/C6.mp3` (MIDI 84, measured +15.4 cents): VCSL `Idiophones/Struck Idiophones/Xylophone/Medium Mallets/Xylo_Medium_C5_ff_01_far.wav`
- `xylophone/G6.mp3` (MIDI 91, measured +16.1 cents): VCSL `Idiophones/Struck Idiophones/Xylophone/Medium Mallets/Xylo_Medium_G5_ff_01_far.wav`

### glockenspiel

- `glockenspiel/G5.mp3` (MIDI 79, measured +8.1 cents): VCSL `Idiophones/Struck Idiophones/Glockenspiel/glock_medium_G4_01.wav`
- `glockenspiel/C6.mp3` (MIDI 84, measured +11.8 cents): VCSL `Idiophones/Struck Idiophones/Glockenspiel/glock_medium_C5_01.wav`
- `glockenspiel/G6.mp3` (MIDI 91, measured +11.9 cents): VCSL `Idiophones/Struck Idiophones/Glockenspiel/glock_medium_G5_01.wav`
- `glockenspiel/C7.mp3` (MIDI 96, measured +15.3 cents): VCSL `Idiophones/Struck Idiophones/Glockenspiel/glock_medium_C6_01.wav`
- `glockenspiel/G7.mp3` (MIDI 103, measured +15.7 cents): VCSL `Idiophones/Struck Idiophones/Glockenspiel/glock_medium_G6_01.wav`

### handbells

- `handbells/C4.mp3` (MIDI 60, measured +13.7 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_C3_r01_main.wav`
- `handbells/D4.mp3` (MIDI 62, measured +11.6 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_D3_r01_main.wav`
- `handbells/E4.mp3` (MIDI 64, measured +6.6 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_E3_r01_main.wav`
- `handbells/Fs4.mp3` (MIDI 66, measured +12.5 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_F#3_r01_main.wav`
- `handbells/Gs4.mp3` (MIDI 68, measured +1.7 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_G#3_r01_main.wav`
- `handbells/As4.mp3` (MIDI 70, measured +3.3 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_A#3_r01_main.wav`
- `handbells/C5.mp3` (MIDI 72, measured +0.7 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_C4_r01_main.wav`
- `handbells/D5.mp3` (MIDI 74, measured +0.2 cents): VCSL `Idiophones/Struck Idiophones/Hand Chimes/sus_D4_r01_main.wav`

### marimba

- `marimba/G3.mp3` (MIDI 55, measured +0.8 cents): VCSL `Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_G2_soft_01.wav`
- `marimba/B3.mp3` (MIDI 59, measured +2.8 cents): VCSL `Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_B2_soft_01.wav`
- `marimba/F4.mp3` (MIDI 65, measured -0.1 cents): VCSL `Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_F3_soft_01.wav`
- `marimba/C5.mp3` (MIDI 72, measured +4.5 cents): VCSL `Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_C4_soft_01.wav`
- `marimba/G5.mp3` (MIDI 79, measured -2.2 cents): VCSL `Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_G4_soft_01.wav`

### psaltery

- `psaltery/As4.mp3` (MIDI 70, measured -0.0 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_A#3_Main_Pluck_rr1.wav`
- `psaltery/C5.mp3` (MIDI 72, measured -1.0 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_C4_Main_Pluck_rr1.wav`
- `psaltery/D5.mp3` (MIDI 74, measured +1.3 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_D4_Main_Pluck_rr1.wav`
- `psaltery/E5.mp3` (MIDI 76, measured -2.7 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_E4_Main_Pluck_rr2.wav`
- `psaltery/Fs5.mp3` (MIDI 78, measured -0.4 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_F#4_Main_Pluck_rr1.wav`
- `psaltery/Gs5.mp3` (MIDI 80, measured -0.7 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_G#4_Main_Pluck_rr3.wav`
- `psaltery/As5.mp3` (MIDI 82, measured -0.5 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_A#4_Main_Pluck_rr1.wav`
- `psaltery/C6.mp3` (MIDI 84, measured +0.0 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_C5_Main_Pluck_rr1.wav`
- `psaltery/D6.mp3` (MIDI 86, measured -0.1 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_D5_Main_Pluck_rr1.wav`
- `psaltery/E6.mp3` (MIDI 88, measured -0.2 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_E5_Main_Pluck_rr1.wav`
- `psaltery/Fs6.mp3` (MIDI 90, measured -2.1 cents): VCSL `Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck/BowedPsaltery_F#5_Main_Pluck_rr3.wav`

### balafon

- `balafon/Cs4.mp3` (MIDI 61, measured +10.5 cents): VCSL `Idiophones/Struck Idiophones/Balafon/Soft Mallet/EthnicXylo_softM_C#3_vl2_rr1_Mid.wav`
- `balafon/C5.mp3` (MIDI 72, measured -3.0 cents): VCSL `Idiophones/Struck Idiophones/Balafon/Soft Mallet/EthnicXylo_softM_C4_vl2_rr1_Mid.wav`
- `balafon/F5.mp3` (MIDI 77, measured +1.3 cents): VCSL `Idiophones/Struck Idiophones/Balafon/Soft Mallet/EthnicXylo_softM_F4_vl2_rr1_Mid.wav`
- `balafon/C6.mp3` (MIDI 84, measured -0.9 cents): VCSL `Idiophones/Struck Idiophones/Balafon/Soft Mallet/EthnicXylo_softM_C5_vl2_rr1_Mid.wav`
- `balafon/F6.mp3` (MIDI 89, measured -14.2 cents): VCSL `Idiophones/Struck Idiophones/Balafon/Soft Mallet/EthnicXylo_softM_F5_vl2_rr2_Mid.wav`

### bass

- `bass/As1.mp3` (MIDI 34, measured +5.3 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_A#0_v1_rr1.wav`
- `bass/C2.mp3` (MIDI 36, measured +5.7 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_C1_v1_rr1.wav`
- `bass/D2.mp3` (MIDI 38, measured +8.1 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_D1_v1_rr1.wav`
- `bass/Fs2.mp3` (MIDI 42, measured +0.2 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_F#1_v1_rr1.wav`
- `bass/A2.mp3` (MIDI 45, measured +14.7 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_A1_v1_rr1.wav`
- `bass/Cs3.mp3` (MIDI 49, measured +3.8 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_C#2_v1_rr1.wav`
- `bass/E3.mp3` (MIDI 52, measured +1.6 cents): VSCO 2 CE `Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_E2_v1_rr1.wav`

### guitar

- `guitar/E2.mp3` (MIDI 40, measured +6.2 cents): FluidR3_GM SoundFont (preset 24 sample 910_Nylon_E3.wav)
- `guitar/A2.mp3` (MIDI 45, measured -2.0 cents): FluidR3_GM SoundFont (preset 24 sample 909_Nylon_A3.wav)
- `guitar/D3.mp3` (MIDI 50, measured +0.7 cents): FluidR3_GM SoundFont (preset 24 sample 908_Nylon_D4.wav)
- `guitar/G3.mp3` (MIDI 55, measured -13.8 cents): FluidR3_GM SoundFont (preset 24 sample 907_Nylon_G4.wav)
- `guitar/B3.mp3` (MIDI 59, measured +1.1 cents): FluidR3_GM SoundFont (preset 24 sample 906_Nylon_B4.wav)
- `guitar/E4.mp3` (MIDI 64, measured -0.0 cents): FluidR3_GM SoundFont (preset 24 sample 905_Nylon_E5.wav)
- `guitar/A4.mp3` (MIDI 69, measured +7.5 cents): FluidR3_GM SoundFont (preset 24 sample 904_Nylon_A5.wav)
- `guitar/E5.mp3` (MIDI 76, measured +11.5 cents): FluidR3_GM SoundFont (preset 24 sample 902_Nylon_E6.wav)

### koto

- `koto/C4.mp3` (MIDI 60, measured -1.3 cents): FluidR3_GM SoundFont (preset 107 sample 568_Koto_C_5(R).wav)
- `koto/Fs4.mp3` (MIDI 66, measured -0.7 cents): FluidR3_GM SoundFont (preset 107 sample 567_Koto_F#_5(R).wav)
- `koto/Fs5.mp3` (MIDI 78, measured -4.4 cents): FluidR3_GM SoundFont (preset 107 sample 566_Koto_F#_6(R).wav)

### sitar

- `sitar/E3.mp3` (MIDI 52, measured +0.7 cents): FluidR3_GM SoundFont (preset 104 sample 75_sitar_e2(L).wav)
- `sitar/G3.mp3` (MIDI 55, measured -1.6 cents): FluidR3_GM SoundFont (preset 104 sample 73_sitar_g2(L).wav)
- `sitar/C4.mp3` (MIDI 60, measured +2.3 cents): FluidR3_GM SoundFont (preset 104 sample 71_sitar_c3(L).wav)

### darbuka

- `darbuka/dum1.mp3`: VCSL `Membranophones/Struck Membranophones/Darbuka/Darbuka_1_hit_vl2_rr1.wav`
- `darbuka/dum2.mp3`: VCSL `Membranophones/Struck Membranophones/Darbuka/Darbuka_1_hit_vl2_rr2.wav`
- `darbuka/tak1.mp3`: VCSL `Membranophones/Struck Membranophones/Darbuka/Darbuka_2_hit_vl2_rr1.wav`
- `darbuka/tak2.mp3`: VCSL `Membranophones/Struck Membranophones/Darbuka/Darbuka_3_hit_vl2_rr1.wav`

### daff

- `daff/dum.mp3`: Freesound [bendir_basicStrokes.wav](https://freesound.org/people/barisbozkurt/sounds/140291/) by barisbozkurt, from 0.10s
- `daff/tek.mp3`: Freesound [bendir_basicStrokes.wav](https://freesound.org/people/barisbozkurt/sounds/140291/) by barisbozkurt, from 1.92s

### riq

- `riq/dum.mp3`: VCSL `Membranophones/Struck Membranophones/Frame Drum/HDrumS_Hit_v3_rr1_Sum.wav`
- `riq/tak.mp3`: VCSL `Idiophones/Struck Idiophones/Tambourine 1/Tamb1_Hit_v2_rr1_Mid.wav`

### claves

- `claves/hit1.mp3`: VCSL `Idiophones/Struck Idiophones/Claves/Claves1_Hit_v3_rr1_Mid.wav`
- `claves/hit2.mp3`: VCSL `Idiophones/Struck Idiophones/Claves/Claves1_Hit_v2_rr1_Mid.wav`

### paila

- `paila/low.mp3`: Freesound [Timbales Low (Hembra)](https://freesound.org/people/Sassaby/sounds/533094/) by Sassaby
- `paila/high.mp3`: Freesound [Timbales - High (Macho)](https://freesound.org/people/Sassaby/sounds/533095/) by Sassaby
- `paila/rim.mp3`: Freesound [Timbales High Rimshot (Macho)](https://freesound.org/people/Sassaby/sounds/533089/) by Sassaby

### kit

- `kit/kick.mp3`: VCSL `Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v5_rr1_Sum.wav`
- `kit/snare.mp3`: VCSL `Membranophones/Struck Membranophones/Snare Drum, Modern 1/Snare2_HitSN_v5_rr1_Mid.wav`
- `kit/hat.mp3`: VCSL `Idiophones/Struck Idiophones/Hi-Hat Cymbal/HiHat_HitC_v3_rr1_Mid.wav`

### surdo

- `surdo/hit.mp3`: Freesound [Alfaia Hit (combined)](https://freesound.org/people/Sassaby/sounds/511275/) by Sassaby

### taiko

- `taiko/don.mp3`: FluidR3_GM SoundFont (preset 116, Taiko Drum, sample `423_Taiko_Drum(L).wav`)
- `taiko/ka.mp3`: VCSL `Membranophones/Struck Membranophones/Tom 1/TomH_rimS_v2_rr1_Mid.wav`

### bell

- `bell/low.mp3`: VCSL `Idiophones/Struck Idiophones/Agogo Bells/Agogo_Low_v2_rr1_Mid.wav`
- `bell/high.mp3`: VCSL `Idiophones/Struck Idiophones/Agogo Bells/Agogo_High_v3_rr1_Mid.wav`

### tabla

- `tabla/tun.mp3`: Freesound [tun_2.wav](https://freesound.org/people/mmiron/sounds/130419/) by mmiron
- `tabla/na.mp3`: Freesound [na.wav](https://freesound.org/people/mmiron/sounds/130421/) by mmiron
- `tabla/ke.mp3`: Freesound [ke_3.wav](https://freesound.org/people/mmiron/sounds/130423/) by mmiron
- `tabla/te.mp3`: Freesound [te.wav](https://freesound.org/people/mmiron/sounds/130429/) by mmiron

### body

- `body/clap1.mp3`: VCSL `Idiophones/Struck Idiophones/Claps/Clap_rr2.wav`
- `body/clap2.mp3`: VCSL `Idiophones/Struck Idiophones/Claps/Clap_rr4.wav`
- `body/snap1.mp3`: Freesound [Finger Snaps 1.WAV](https://freesound.org/people/DSISStudios/sounds/386718/) by DSISStudios, from 2.00s, high-passed at 400 Hz
- `body/snap2.mp3`: Freesound [Finger Snaps 1.WAV](https://freesound.org/people/DSISStudios/sounds/386718/) by DSISStudios, from 0.27s, high-passed at 400 Hz
- `body/stomp.mp3`: Freesound [Stomp Soft](https://freesound.org/people/brettrader/sounds/683044/) by brettrader
- `body/drum.mp3`: VCSL `Membranophones/Struck Membranophones/Tom 1/Mallet/TomH_HitM_v3_rr1_Mid.wav`

## FluidR3_GM licence (MIT)

The guitar, koto, sitar and taiko recordings come from the FluidR3_GM SoundFont:

```
Copyright (c) 2000-2002, 2008 Frank Wen <getfrank@gmail.com>
Copyright (c) 2008 Toby Smithe

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
