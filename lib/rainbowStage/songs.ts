// Rainbow Stage: the songs. Most are public domain, taken note
// for note from its source (lib/rainbowStage/sources.ts: Walter Crane's
// nursery-song books of 1877 and 1878, Weckerlin's "Chansons de France"
// and Poulsson and Roeske's "Finger Plays", 1893) and written here moved into a key
// that fits the Boomwhackers (Do to high Do, no sharps or flats): `transpose`
// semitones from the source. npm run check:rainbow-stage checks each one
// against its source, note for note.
//
// melody: LilyPond-style, absolute octaves (c' = middle C, c'' = high C),
// durations 16 8 8. 4 4. 2 2. 1, "~" = tied, "r" = rest, "|" = bar line.
// A short first bar is a pick-up (the last bar makes up the difference).
//
// origin "ritmo": a Ritmo original, composed for Ritmo (no source; credited
// "Ritmo original (composed for Ritmo)"). These are written in G with only
// Sol La Si and high Do' Re' (G4–D5), the recorder's Easy notes, and come
// with their own chords (`chords`: G, C and D, bar by bar, chord names in
// a bar share it equally); the other songs' chords are worked out from the
// melody.

export type SongLevel = "easy" | "medium";

export interface SongDef {
  id: string;
  title: string;
  level: SongLevel;
  time: "2/4" | "3/4" | "4/4" | "3/8" | "6/8";
  transpose: number; // semitones from the source
  tonic: "C" | "F" | "G"; // the home note after moving
  bpm: number; // a good starting tempo (beats a minute: a dotted quarter in 6/8 and 3/8)
  melody: string;
  origin?: "ritmo";
  chords?: string;
}

export const SONGS: SongDef[] = [
  {
    id: "bo-peep",
    title: "Little Bo-Peep",
    level: "easy",
    time: "6/8",
    transpose: -5,
    tonic: "C",
    bpm: 50,
    melody: "c'8 c'8 c'8 c'4 c'8 | d'4 d'8 d'4 d'8 | e'8 f'8 g'8 g'8 f'8 e'8 | e'4. d'4 r8 | g'8 e'8 e'8 e'4 e'8 | f'8 d'8 d'8 d'4 d'8 | e'8 f'8 e'8 d'8 c'8 d'8 | c'4. c'4 r8",
  },
  {
    id: "pussy-cat",
    title: "Pussy-Cat, Pussy-Cat",
    level: "easy",
    time: "3/4",
    transpose: -2,
    tonic: "F",
    bpm: 90,
    melody: "f'4. g'8 f'4 | a'2. | g'4. f'8 g'4 | f'2. | c''4 e'4 e'4 | e'4. f'8 g'4 | g'4 f'4 f'4 | f'2.",
  },
  {
    id: "margery-daw",
    title: "See-Saw, Margery Daw",
    level: "easy",
    time: "6/8",
    transpose: -5,
    tonic: "C",
    bpm: 50,
    melody: "c'4. g'4. | e'8 d'8 e'8 c'4. | c'4 c'8 g'4 g'8 | e'8 d'8 e'8 c'4. | e'4 c'8 g'4 g'8 | e'4 c'8 d'4 g'8 | g'4 e'8 a'4 f'8 | e'8 f'8 d'8 c'4.",
  },
  {
    id: "dance-a-baby",
    title: "Dance a Baby",
    level: "easy",
    time: "6/8",
    transpose: -5,
    tonic: "C",
    bpm: 50,
    melody: "c'4 g'8 g'4 f'8 | e'8 g'4~ g'4 r8 | c'4 g'8 g'8 g'8 f'8 | e'8 g'4~ g'4 r8 | e'8 d'8 e'8 c'4. | g'8 f'8 g'8 e'4 g'8 | a'4 g'8 g'4 f'8 | e'8 c'4~ c'4 r8",
  },
  {
    id: "three-ships",
    title: "I Saw Three Ships",
    level: "easy",
    time: "6/8",
    transpose: -5,
    tonic: "C",
    bpm: 50,
    melody: "c'8 | c'4 c'8 c'4 a'8 | g'4 f'8 e'4. | d'8 e'8 f'8 e'4. | d'8 e'8 f'8 e'4 c'8 | c'4 c'8 c'4 a'8 | g'4 f'8 e'4 g'8 | a'8 g'8 f'8 e'8 d'8 c'8 | d'4. c'4",
  },
  {
    id: "schlaf",
    title: "Schlaf, Kindlein, Schlaf",
    level: "easy",
    time: "6/8",
    transpose: -3,
    tonic: "C",
    bpm: 50,
    melody: "e'4. d'4 d'8 | c'4. r4 r8 | e'4 e'8 d'8 e'8 d'8 | c'4. r4 r8 | c'4 c'8 c'8 d'8 e'8 | f'4 e'8 d'4 r8 | d'4 e'8 f'8 g'8 a'8 | g'4 f'8 e'4 r8 | g'4. d'8 e'8 f'8 | e'4. r4 r8 | g'4. f'8 e'8 f'8 | e'2.",
  },
  {
    id: "lavender",
    title: "Lavender's Blue",
    level: "easy",
    time: "3/8",
    transpose: -7,
    tonic: "C",
    bpm: 47,
    melody: "c'8 g'8 g'8 | g'8 f'16 e'16 d'16 c'16 | c'8 a'8 a'8 | a'4. | c'8 g'8 g'8 | g'8 f'16 e'16 d'16 c'16 | f'8 e'8 d'8 | c'4.",
  },
  {
    id: "kittens",
    title: "The Three Little Kittens",
    level: "easy",
    time: "6/8",
    transpose: -5,
    tonic: "F",
    bpm: 50,
    melody: "c'16 c'16 | f'4 f'16 f'16 c'8 c'8 c'8 | a'4 a'8 f'8 f'8 f'8 | g'4 g'8 e'4 e'8 | f'2. | f'4. c'4. | a'4. f'4. | g'4. e'4. | f'2 r8",
  },
  {
    id: "warm-hands",
    title: "Warm Hands",
    level: "easy",
    time: "4/4",
    transpose: -7,
    tonic: "F",
    bpm: 86,
    melody: "c'4 f'4 f'4. f'8 | c'8. f'16 f'8. f'16 f'2 | c'8. f'16 f'8. f'16 f'8. f'16 f'4 | a'8. f'16 f'4 f'2",
  },
  {
    id: "scarecrow",
    title: "The Scarecrow",
    level: "easy",
    time: "6/8",
    transpose: -5,
    tonic: "C",
    bpm: 50,
    melody: "c'8 | c'4 e'8 g'4 e'8 | a'4 f'8 d'4 c'8 | c'4 e'8 g'4 e'8 | a'4 f'8 d'4 c'8 | c'4 e'8 g'4 e'8 | a'4 f'8 d'4 g'8 | g'4.~ g'8. f'16 e'16 f'16 | d'4.~ d'4 e'8 | f'4.~ f'8. e'16 d'16 e'16 | c'4.~ c'4",
  },
  {
    id: "dagobert",
    title: "Le bon roi Dagobert",
    level: "easy",
    time: "6/8",
    transpose: -7,
    tonic: "C",
    bpm: 50,
    melody: "e'8 | e'4 d'8 d'4 c'8 | c'4. d'4. | e'8 f'8 e'8 d'8 c'8 d'8 | d'4.~ d'4 e'8 | e'4 d'8 d'4 c'8 | c'4. d'4. | e'8 f'8 e'8 d'8 c'8 d'8 | c'4.~ c'8 c'8 d'8 | e'4 e'8 e'8 f'8 g'8 | d'4 d'8 d'8 c'8 d'8 | e'4 e'8 e'8 f'8 g'8 | d'4 d'8 d'4 e'8 | e'4 d'8 d'4 c'8 | c'4. d'4. | e'8 f'8 e'8 d'8 c'8 d'8 | c'4.~ c'4",
  },
  {
    id: "all-for-baby",
    title: "All for Baby",
    level: "easy",
    time: "2/4",
    transpose: -3,
    tonic: "C",
    bpm: 86,
    melody: "e'8 g'8 f'8 d'8 | e'4 c'4 | d'8 d'8 e'8 e'8 | d'4 r4 | e'8 g'8 f'8 d'8 | e'4 c'4 | d'8 d'8 e'8 d'8 | c'4 r4",
  },
  // --- Ritmo originals (composed for Ritmo), Easy recorder: Sol La Si Do' Re' ---
  {
    id: "morning-bell",
    title: "Morning Bell",
    level: "easy",
    origin: "ritmo",
    time: "4/4",
    transpose: 0,
    tonic: "G",
    bpm: 92,
    melody: "g'4 a'4 b'2 | b'4 a'4 g'2 | a'4 b'4 c''4 b'4 | a'1 | g'4 a'4 b'2 | d''4 c''4 b'2 | b'4 a'4 a'4 b'4 | g'1",
    chords: "G | G | D C | D | G | G | G D | G",
  },
  {
    id: "little-waltz",
    title: "Little Waltz",
    level: "easy",
    origin: "ritmo",
    time: "3/4",
    transpose: 0,
    tonic: "G",
    bpm: 100,
    melody: "b'2 a'4 | g'2. | a'2 b'4 | c''2. | d''2 c''4 | b'4 a'4 b'4 | a'2 a'4 | g'2.",
    chords: "G | G | D | C | D | G | D | G",
  },
  {
    id: "marching-ants",
    title: "Marching Ants",
    level: "easy",
    origin: "ritmo",
    time: "4/4",
    transpose: 0,
    tonic: "G",
    bpm: 104,
    melody: "g'4 g'4 b'4 b'4 | a'8 a'8 a'4 d''2 | c''4 b'4 a'4 b'4 | g'2 r2 | b'4 b'4 c''4 c''4 | d''8 d''8 d''4 b'2 | a'4 c''4 b'4 a'4 | g'1",
    chords: "G | D | C D | G | G C | G | D | G",
  },
  {
    id: "echo-hill",
    title: "Echo Hill",
    level: "easy",
    origin: "ritmo",
    time: "4/4",
    transpose: 0,
    tonic: "G",
    bpm: 96,
    melody: "d''4 b'4 d''4 b'4 | c''4 a'4 c''2 | b'4 g'4 b'4 g'4 | a'1 | d''4 b'4 d''4 b'4 | c''4 a'4 c''2 | b'4 a'4 b'4 a'4 | g'1",
    chords: "G | C | G | D | G | C | G | G",
  },
  {
    id: "sleepy-moon",
    title: "Sleepy Moon",
    level: "easy",
    origin: "ritmo",
    time: "3/4",
    transpose: 0,
    tonic: "G",
    bpm: 72,
    melody: "b'2. | a'2. | g'2 a'4 | b'2. | c''2 b'4 | a'2 b'4 | a'2. | g'2.",
    chords: "G | D | G | G | C | D | D | G",
  },
  {
    id: "dancing-feet",
    title: "Dancing Feet",
    level: "easy",
    origin: "ritmo",
    time: "2/4",
    transpose: 0,
    tonic: "G",
    bpm: 116,
    melody: "g'8 a'8 b'4 | b'8 a'8 g'4 | b'8 c''8 d''4 | d''8 c''8 b'4 | a'8 b'8 a'8 g'8 | a'4 b'4 | a'8 b'8 a'4 | g'2",
    chords: "G | G | G | G | D | D | D | G",
  },
  {
    id: "baa-baa",
    title: "Baa, Baa, Black Sheep",
    level: "medium",
    time: "2/4",
    transpose: -4,
    tonic: "C",
    bpm: 96,
    melody: "c'4 c'4 | g'4 g'4 | a'8 b'8 c''8 a'8 | g'2 | f'4 f'8 f'8 | e'4 e'4 | d'4 d'4 | c'2 | g'4 g'8 g'8 | f'4 f'8 f'8 | e'4 e'8 e'8 | d'4. d'8 | g'4 g'8 g'8 | f'8 g'8 a'8 f'8 | e'4 d'8 d'8 | c'2",
  },
  {
    id: "blind-mice",
    title: "Three Blind Mice",
    level: "medium",
    time: "6/8",
    transpose: -2,
    tonic: "C",
    bpm: 56,
    melody: "e'4. d'4. | c'4.~ c'8 r8 r8 | g'4. f'8 e'8 f'8 | e'4. r4 g'8 | c''4 c''8 b'8 a'8 b'8 | c''4 g'8 g'4 g'8 | c''8 c''8 c''8 b'8 a'8 b'8 | c''4 g'8 g'4 g'8 | c''8 c''8 c''8 b'8 a'8 b'8 | c''8 g'8 g'8 g'4 f'8 | e'4. d'4. | c'4.~ c'8 r8 r8",
  },
  {
    id: "dickory",
    title: "Hickory, Dickory, Dock",
    level: "medium",
    time: "6/8",
    transpose: -2,
    tonic: "C",
    bpm: 56,
    melody: "e'8 f'8 g'8 g'8 a'8 b'8 | c''4.~ c''4 e'8 | e'8 f'8 g'8 g'8 a'8 b'8 | c''4.~ c''4 g'8 | c''4 c''8 b'4 b'8 | a'4 a'8 g'4. | g'8 a'8 g'8 f'8 e'8 d'8 | c'4.~ c'4 r8",
  },
  {
    id: "st-pauls",
    title: "St. Paul's Steeple",
    level: "medium",
    time: "4/4",
    transpose: -2,
    tonic: "C",
    bpm: 96,
    melody: "c''4 | b'4 a'4 g'4 f'4 | e'4 d'4 c'4 c''4 | a'4 f'4 d'4 b'4 | g'4 e'4 c'4 c''4 | b'4 a'4 g'4 f'4 | e'4 d'4 c'4 e'4 | f'4 a'4 d'4 b'4 | c''4 g'4 e'4 d'4 | c'4 c''4 b'4 a'4 | g'4 f'4 e'4 d'4 | c'4 e'4 f'4 a'4 | d'2 b'2 | c''2.",
  },
  {
    id: "my-lady",
    title: "My Lady's Garden",
    level: "medium",
    time: "6/8",
    transpose: -5,
    tonic: "C",
    bpm: 56,
    melody: "c'8 d'8 e'8 d'4 f'8 | e'4 c'8 c'4. | e'8 f'8 g'8 f'4 a'8 | g'4 e'8 e'4 f'8 | g'4 a'8 g'4 c''8 | g'4 f'8 e'4 f'8 | g'8 a'8 g'8 f'8 e'8 d'8 | c'4.~ c'4 r8",
  },
];
