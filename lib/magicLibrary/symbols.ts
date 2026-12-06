// Magic Library: the music symbols and terms, by level ("aligned with
// common Grade 1–3 theory topics"; no exam board's endorsement is claimed).
//
// Every meaning was checked against published references, not written from
// memory (see REFERENCES at the bottom; the check script tests the data).
// The drawings are in components/magicLibrary/SymbolArt.tsx, by `id`.
//
// Text may hold note-name tokens, swapped for UK or US names:
//   {semibreve} {minim} {crotchet} {quaver} {semiquaver}  (lower case)
//   {Semibreve} … (capitalised)

export type Level = "easy" | "medium" | "hard";
export type NameStyle = "uk" | "us";

export interface SymbolItem {
  id: string;
  level: Level;
  // Its name ("Staccato", "{Crotchet} rest"). For a word that is its own
  // symbol (Allegro, dolce), the word itself.
  name: string;
  // The short meaning on a card or answer button (a few words).
  meaning: string;
  // The one-line, kid-friendly explanation shown after a wrong answer.
  explain: string;
  // True when the "symbol" is a printed word (Allegro, cresc., D.C. al Fine):
  // the meaning card then shows only the meaning, not the word again.
  word?: boolean;
  // Items with the same `sameAs` mean the same thing (rit. and rall.,
  // the < hairpin and cresc.): never two answers in one question, never
  // two pairs in one Memory grid.
  sameAs?: string;
  // Items easily confused (Largo and Adagio are both slow): never
  // offered as each other's wrong answers, so every question has one
  // clearly right answer.
  near?: string;
}

const UK = { semibreve: "semibreve", minim: "minim", crotchet: "crotchet", quaver: "quaver", semiquaver: "semiquaver" };
const US = { semibreve: "whole note", minim: "half note", crotchet: "quarter note", quaver: "eighth note", semiquaver: "sixteenth note" };
// Rests are "whole rest", not "whole note rest", in US style.
const US_REST = { semibreve: "whole", minim: "half", crotchet: "quarter", quaver: "eighth", semiquaver: "sixteenth" };

// Swaps the {tokens} for UK or US note names.
export function named(text: string, style: NameStyle): string {
  return text.replace(/\{([A-Za-z]+)\}( rest)?/g, (_, key: string, rest?: string) => {
    const lower = key.toLowerCase() as keyof typeof UK;
    let word: string;
    if (style === "uk") word = UK[lower] + (rest ?? "");
    else word = rest ? US_REST[lower] + rest : US[lower];
    if (!word) return _;
    return key[0] === key[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
  });
}

export const SYMBOLS: SymbolItem[] = [
  // ───────────── Easy ─────────────
  { id: "treble-clef", level: "easy", name: "Treble clef", meaning: "G clef: for higher notes", explain: "The treble clef curls around the 2nd line, so that line is G." },
  { id: "bass-clef", level: "easy", name: "Bass clef", meaning: "F clef: for lower notes", explain: "The bass clef's two dots sit either side of the 4th line, so that line is F." },

  { id: "semibreve", level: "easy", name: "{Semibreve}", meaning: "4 beats", explain: "A {semibreve} is an open note with no stem. Hold it for 4 beats." },
  { id: "minim", level: "easy", name: "{Minim}", meaning: "2 beats", explain: "A {minim} is an open note with a stem. Hold it for 2 beats." },
  { id: "crotchet", level: "easy", name: "{Crotchet}", meaning: "1 beat", explain: "A {crotchet} is a filled-in note with a stem. It lasts 1 beat." },
  { id: "quaver", level: "easy", name: "{Quaver}", meaning: "½ beat", explain: "A {quaver} has one flag. Two {quaver}s fit in 1 beat." },
  { id: "semibreve-rest", level: "easy", name: "{Semibreve} rest", meaning: "4 beats of silence", explain: "The {semibreve} rest hangs down from the 4th line. It also means a whole bar of rest." },
  { id: "minim-rest", level: "easy", name: "{Minim} rest", meaning: "2 beats of silence", explain: "The {minim} rest sits on top of the middle line, like a hat." },
  { id: "crotchet-rest", level: "easy", name: "{Crotchet} rest", meaning: "1 beat of silence", explain: "The zig-zag {crotchet} rest is 1 beat of silence." },
  { id: "quaver-rest", level: "easy", name: "{Quaver} rest", meaning: "½ beat of silence", explain: "The {quaver} rest looks like a little 7. It is half a beat of silence." },

  { id: "sharp", level: "easy", name: "Sharp", meaning: "Raise the note a semitone", explain: "A sharp makes the note one semitone (one key) higher." },
  { id: "flat", level: "easy", name: "Flat", meaning: "Lower the note a semitone", explain: "A flat makes the note one semitone (one key) lower." },
  { id: "natural", level: "easy", name: "Natural", meaning: "Cancel the sharp or flat", explain: "A natural cancels a sharp or flat: play the plain note." },

  { id: "bar-line", level: "easy", name: "Bar line", meaning: "Divides the music into bars", explain: "Bar lines split the music into bars, each with the same number of beats." },
  { id: "double-bar-line", level: "easy", name: "Double bar line", meaning: "End of a section", explain: "Two thin lines show the end of a section. Something new comes next." },
  { id: "repeat-signs", level: "easy", name: "Repeat signs", meaning: "Play this part again", explain: "Play the music between the two repeat signs, then play it once more." },

  { id: "p", level: "easy", name: "p (piano)", meaning: "Soft (quiet)", explain: "p stands for piano, which means play softly." },
  { id: "f", level: "easy", name: "f (forte)", meaning: "Loud (strong)", explain: "f stands for forte, which means play loudly." },
  { id: "mp", level: "easy", name: "mp (mezzo piano)", meaning: "Moderately soft", explain: "Mezzo means half: mp is a little louder than p." },
  { id: "mf", level: "easy", name: "mf (mezzo forte)", meaning: "Moderately loud", explain: "Mezzo means half: mf is a little softer than f." },
  { id: "cresc-hairpin", level: "easy", name: "Crescendo", meaning: "Gradually louder", explain: "The hairpin opens up: get louder little by little.", sameAs: "louder" },
  { id: "dim-hairpin", level: "easy", name: "Diminuendo", meaning: "Gradually softer", explain: "The hairpin closes up: get softer little by little.", sameAs: "softer" },

  { id: "time-2-4", level: "easy", name: "2/4 time", meaning: "2 {crotchet} beats in a bar", explain: "Top number: 2 beats in a bar. Bottom 4: each beat is a {crotchet}." },
  { id: "time-3-4", level: "easy", name: "3/4 time", meaning: "3 {crotchet} beats in a bar", explain: "Top number: 3 beats in a bar. Bottom 4: each beat is a {crotchet}." },
  { id: "time-4-4", level: "easy", name: "4/4 time", meaning: "4 {crotchet} beats in a bar", explain: "Top number: 4 beats in a bar. Bottom 4: each beat is a {crotchet}." },

  // ───────────── Medium ─────────────
  { id: "pp", level: "medium", name: "pp (pianissimo)", meaning: "Very soft", explain: "pp is pianissimo: even softer than p." },
  { id: "ff", level: "medium", name: "ff (fortissimo)", meaning: "Very loud", explain: "ff is fortissimo: even louder than f." },
  { id: "sfz", level: "medium", name: "sfz (sforzando)", meaning: "Suddenly very loud on one note", explain: "sfz gives just that one note a sudden, strong push." },

  { id: "accent", level: "medium", name: "Accent", meaning: "Play this note stronger", explain: "The > accent says: make this note stand out with a stronger start." },
  { id: "staccato", level: "medium", name: "Staccato", meaning: "Short and detached", explain: "A dot over or under the note head means staccato: short, with a gap after it." },
  { id: "tenuto", level: "medium", name: "Tenuto", meaning: "Hold for its full length", explain: "The little line means tenuto: hold the note for all its value, maybe leaning on it a little." },
  { id: "slur", level: "medium", name: "Slur", meaning: "Different notes, play smoothly", explain: "A slur curves over different notes: play them smoothly, with no gaps." },
  { id: "tie", level: "medium", name: "Tie", meaning: "Same note: hold as one", explain: "A tie joins two notes of the same pitch: play once and hold for both." },
  { id: "fermata", level: "medium", name: "Fermata (pause)", meaning: "Hold longer than written", explain: "The fermata is a pause: hold the note longer, for as long as feels right." },
  { id: "dotted-minim", level: "medium", name: "Dotted {minim}", meaning: "3 beats", explain: "A dot adds half the note's value: 2 + 1 = 3 beats." },
  { id: "dotted-crotchet", level: "medium", name: "Dotted {crotchet}", meaning: "1½ beats", explain: "A dot adds half the note's value: 1 + ½ = 1½ beats." },
  { id: "semiquaver", level: "medium", name: "{Semiquaver}", meaning: "¼ beat", explain: "A {semiquaver} has two flags. Four of them fit in 1 beat." },
  { id: "semiquaver-rest", level: "medium", name: "{Semiquaver} rest", meaning: "¼ beat of silence", explain: "The {semiquaver} rest has two little hooks: a quarter of a beat of silence." },

  { id: "dc-al-fine", level: "medium", name: "D.C. al Fine", meaning: "Back to the start, end at Fine", explain: "Da capo means 'from the head': go back to the beginning and stop at Fine.", word: true },
  { id: "ds", level: "medium", name: "D.S.", meaning: "Go back to the sign (segno)", explain: "Dal segno means 'from the sign': go back to the segno sign and play on from there.", word: true },
  { id: "segno", level: "medium", name: "Segno (the sign)", meaning: "The place D.S. jumps back to", explain: "The segno is the sign that D.S. sends you back to." },
  { id: "fine", level: "medium", name: "Fine", meaning: "The end", explain: "Fine (say FEE-neh) means the end. Stop here after a D.C. or D.S.", word: true },
  { id: "coda", level: "medium", name: "Coda", meaning: "Jump to the ending section", explain: "The coda sign marks the ending part. Jump to it when the music says 'to Coda'." },
  { id: "volta", level: "medium", name: "1st and 2nd time bars", meaning: "Different endings for the repeat", explain: "Play the 1st-time bar the first time. On the repeat, skip it and play the 2nd-time bar." },

  { id: "largo", level: "medium", name: "Largo", meaning: "Slow and broad", explain: "Largo means broad: slow and stately.", word: true, near: "slow" },
  { id: "adagio", level: "medium", name: "Adagio", meaning: "Slow", explain: "Adagio means slow, played with lots of feeling.", word: true, near: "slow" },
  { id: "andante", level: "medium", name: "Andante", meaning: "At a walking pace", explain: "Andante comes from 'to walk': a steady walking speed.", word: true },
  { id: "moderato", level: "medium", name: "Moderato", meaning: "At a moderate speed", explain: "Moderato means not fast and not slow: a medium speed.", word: true },
  { id: "allegro", level: "medium", name: "Allegro", meaning: "Fast and lively", explain: "Allegro means cheerful: quick and bright.", word: true, near: "fast" },
  { id: "presto", level: "medium", name: "Presto", meaning: "Very fast", explain: "Presto is very fast, faster than Allegro.", word: true, near: "fast" },
  { id: "rit", level: "medium", name: "rit.", meaning: "Gradually slower", explain: "rit. is short for ritardando: slow down little by little.", word: true, sameAs: "slower" },
  { id: "rall", level: "medium", name: "rall.", meaning: "Gradually slower", explain: "rall. is short for rallentando: slow down little by little.", word: true, sameAs: "slower" },
  { id: "accel", level: "medium", name: "accel.", meaning: "Gradually faster", explain: "accel. is short for accelerando: speed up little by little.", word: true },
  { id: "a-tempo", level: "medium", name: "a tempo", meaning: "Back to the first speed", explain: "a tempo means 'in time': go back to the speed you had before.", word: true },
  { id: "legato", level: "medium", name: "legato", meaning: "Smoothly, joined up", explain: "legato means 'tied together': no gaps between the notes.", word: true },
  { id: "cresc", level: "medium", name: "cresc.", meaning: "Gradually louder", explain: "cresc. is short for crescendo: get louder little by little.", word: true, sameAs: "louder" },
  { id: "dim", level: "medium", name: "dim.", meaning: "Gradually softer", explain: "dim. is short for diminuendo: get softer little by little.", word: true, sameAs: "softer" },

  // ───────────── Hard ─────────────
  { id: "alto-clef", level: "hard", name: "Alto clef", meaning: "C clef: middle line is middle C", explain: "The alto clef points to the middle line: that line is middle C. Violas read it." },
  { id: "ledger-lines", level: "hard", name: "Ledger lines", meaning: "Short lines beyond the staff", explain: "Ledger lines are short extra lines for notes too high or low for the staff." },
  { id: "double-sharp", level: "hard", name: "Double sharp", meaning: "Raise the note 2 semitones", explain: "A double sharp, like a small x, raises the note two semitones, a whole tone." },
  { id: "double-flat", level: "hard", name: "Double flat", meaning: "Lower the note 2 semitones", explain: "A double flat, two flats together, lowers the note two semitones, a whole tone." },
  { id: "time-6-8", level: "hard", name: "6/8 time", meaning: "6 {quaver}s in 2 beats", explain: "6/8 has six {quaver}s in a bar, grouped in two beats of three: each beat is a dotted {crotchet}." },
  { id: "time-3-8", level: "hard", name: "3/8 time", meaning: "3 {quaver}s in a bar", explain: "3/8 has three {quaver}s in each bar." },
  { id: "time-9-8", level: "hard", name: "9/8 time", meaning: "9 {quaver}s in 3 beats", explain: "9/8 has nine {quaver}s in a bar, grouped in three beats of three: each beat is a dotted {crotchet}." },
  { id: "time-12-8", level: "hard", name: "12/8 time", meaning: "12 {quaver}s in 4 beats", explain: "12/8 has twelve {quaver}s in a bar, grouped in four beats of three: each beat is a dotted {crotchet}." },
  { id: "triplet", level: "hard", name: "Triplet", meaning: "3 notes in the time of 2", explain: "The little 3 means: fit three notes into the time of two." },
  { id: "acciaccatura", level: "hard", name: "Acciaccatura", meaning: "Crushed note, very quick", explain: "The small note with a slash is crushed in as fast as you can, just before the main note.", near: "grace" },
  { id: "appoggiatura", level: "hard", name: "Appoggiatura", meaning: "Leaning note, on the beat", explain: "The small note without a slash leans on the main note and takes part of its time, often about half.", near: "grace" },
  { id: "trill", level: "hard", name: "Trill", meaning: "Fast shake with the note above", explain: "tr means trill: play the note and the note above, back and forth, quickly." },
  { id: "mordent", level: "hard", name: "Upper mordent", meaning: "Note, note above, note: quickly", explain: "The short wavy sign means: the note, the note above, then the note again, quickly." },
  { id: "turn", level: "hard", name: "Turn", meaning: "Note above, note, note below, note", explain: "The turn goes around the note: the one above, the note, the one below, the note." },
  { id: "8va", level: "hard", name: "8va", meaning: "Play an octave higher", explain: "8va over the notes means play them an octave (8 notes) higher than written." },
  { id: "ped", level: "hard", name: "Ped.", meaning: "Press the sustain pedal", explain: "Ped. means press the piano's right pedal down. The star sign shows where to lift it." },

  { id: "dolce", level: "hard", name: "dolce", meaning: "Sweetly", explain: "dolce means sweet: play gently and sweetly.", word: true },
  { id: "cantabile", level: "hard", name: "cantabile", meaning: "In a singing style", explain: "cantabile means singing: make the tune sing like a voice.", word: true },
  { id: "espressivo", level: "hard", name: "espressivo", meaning: "Expressively, with feeling", explain: "espressivo means play with lots of expression and feeling.", word: true },
  { id: "con-moto", level: "hard", name: "con moto", meaning: "With movement", explain: "con moto means 'with motion': keep the music moving along.", word: true },
  { id: "sostenuto", level: "hard", name: "sostenuto", meaning: "Sustained", explain: "sostenuto means sustained: hold the notes their full length.", word: true },
  { id: "giocoso", level: "hard", name: "giocoso", meaning: "Playfully", explain: "giocoso means playful, like a game (gioco means game).", word: true },
  { id: "maestoso", level: "hard", name: "maestoso", meaning: "Majestically", explain: "maestoso means majestic and stately, like a king or queen arriving.", word: true },
  { id: "poco", level: "hard", name: "poco", meaning: "A little", explain: "poco means a little, as in poco rit.: slow down a little.", word: true },
  { id: "molto", level: "hard", name: "molto", meaning: "Very, much", explain: "molto means very or much, as in molto allegro: very fast.", word: true },
  { id: "piu", level: "hard", name: "più", meaning: "More", explain: "più means more, as in più mosso: more movement.", word: true },
  { id: "meno", level: "hard", name: "meno", meaning: "Less", explain: "meno means less, as in meno mosso: less movement, a bit slower.", word: true },
  { id: "sempre", level: "hard", name: "sempre", meaning: "Always", explain: "sempre means always, as in sempre p: stay soft the whole time.", word: true },
  { id: "subito", level: "hard", name: "subito", meaning: "Suddenly", explain: "subito means suddenly, as in subito p: suddenly soft.", word: true },
];

export const LEVELS: Record<Level, { label: string; detail: string; grid: { cols: number; rows: number } }> = {
  easy: { label: "Easy", detail: "Clefs, notes and rests, sharps and flats, p and f, bar lines, 2/4 3/4 4/4", grid: { cols: 4, rows: 3 } },
  medium: { label: "Medium", detail: "pp ff sfz, staccato and accents, ties and slurs, D.C. and D.S., tempo words", grid: { cols: 4, rows: 4 } },
  hard: { label: "Hard", detail: "Alto clef, compound time, ornaments, grace notes, 8va, Ped., expression words", grid: { cols: 5, rows: 4 } },
};

export const LEVEL_NOTE = "Aligned with common Grade 1–3 theory topics.";

export function byId(id: string): SymbolItem {
  const s = SYMBOLS.find((x) => x.id === id);
  if (!s) throw new Error(`No symbol ${id}`);
  return s;
}

// A level's pool: that level's own items plus the ones below it.
export function poolFor(level: Level): SymbolItem[] {
  const order: Level[] = ["easy", "medium", "hard"];
  const upTo = order.indexOf(level);
  return SYMBOLS.filter((s) => order.indexOf(s.level) <= upTo);
}

// Can `a` and `b` be offered together (as answers, or as pairs in one grid)?
export function canMix(a: SymbolItem, b: SymbolItem): boolean {
  if (a.id === b.id) return false;
  if (a.sameAs && a.sameAs === b.sameAs) return false;
  if (a.near && a.near === b.near) return false;
  return a.meaning !== b.meaning;
}

// Where each meaning was checked (fetched 2026-12-06).
export const REFERENCES = [
  "https://en.wikipedia.org/wiki/Dynamics_(music)",
  "https://en.wikipedia.org/wiki/Tempo",
  "https://en.wikipedia.org/wiki/Glossary_of_musical_terminology",
  "https://en.wikipedia.org/wiki/List_of_musical_symbols",
  "https://en.wikipedia.org/wiki/Ornament_(music)",
  "https://en.wikipedia.org/wiki/Grace_note",
  "https://en.wikipedia.org/wiki/Dal_segno",
  "https://en.wikipedia.org/wiki/Clef",
  "https://en.wikipedia.org/wiki/Rest_(music)",
  "https://en.wikipedia.org/wiki/Half_note",
  "https://en.wikipedia.org/wiki/Time_signature",
  "https://en.wikipedia.org/wiki/Repeat_sign",
  "https://en.wikipedia.org/wiki/Tuplet",
  "https://en.wikipedia.org/wiki/Sustain_pedal",
  "https://en.wikipedia.org/wiki/Tie_(music)",
  "https://en.wikipedia.org/wiki/Slur_(music)",
  "https://en.wikipedia.org/wiki/Staccato",
  "https://en.wikipedia.org/wiki/Tenuto",
  "https://www.dolmetsch.com/musictheory1.htm",
  "https://piano-keyboard-guide.com/?p=1014",
  "https://musictheory.net/lessons/13",
] as const;
