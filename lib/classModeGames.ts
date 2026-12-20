// The 23 Class Mode games (public/class-mode.html), for the teacher's Game
// Library. `key` is the game's key in Class Mode's GAMES, so "Play in class"
// opens /class-mode?game=<key> with the game already selected. Titles,
// descriptions and levels are copied from Class Mode; keep them in step
// when a Class Mode game changes (scripts/check-class-mode-games.ts checks
// the keys and titles).
//
// `student` is the matching student game in lib/gameRegistry.ts, when there
// is one: its library card gets a "Play in class" button too.

export interface ClassModeGame {
  key: string;
  title: string;
  concept: string;
  description: string;
  teaches: string;
  levels: string[];
  emoji: string;
  color: string; // the card picture's background
  student?: string; // lib/gameRegistry.ts id
}

export const CLASS_MODE_GAMES: ClassModeGame[] = [
  { key: "updown", title: "Up or Down", concept: "pitch", emoji: "↕️", color: "#DDEBFF", student: "up-or-down",
    description: "The class hears a melody and shows whether it goes up or down.",
    teaches: "Pitch direction: hearing a melody rise or fall, from a big slide to small steps.",
    levels: ["Big slide", "5 notes", "3 small steps"] },
  { key: "happy", title: "Happy or Sad", concept: "mood", emoji: "😊", color: "#FFF1C9", student: "happy-or-sad",
    description: "The class hears a short tune and shows if it sounds happy or sad.",
    teaches: "Major and minor: hearing the mood of a tune.",
    levels: ["Very clear", "Medium", "Tricky"] },
  { key: "rhythm", title: "Rhythm Jump", concept: "rhythm", emoji: "👏", color: "#FFE1D6", student: "rhythm-jump",
    description: "The class hears a rhythm, then a team claps it back with the beat.",
    teaches: "Rhythm and pulse: ta, ti-ti, ti-ka-ti-ka and shh, clapped back in time.",
    levels: ["Ta and shh, 2 bars", "+ ti-ti", "+ ti-ka-ti-ka"] },
  { key: "train", title: "Music Train", concept: "tempo", emoji: "🚂", color: "#E3F4E1", student: "music-train",
    description: "The class hears the train music and shows if it is slow or fast.",
    teaches: "Tempo: hearing slow and fast music.",
    levels: ["Very clear", "Medium", "Tricky"] },
  { key: "sleepy", title: "Sleepy Town", concept: "dynamics", emoji: "😴", color: "#E9E4FF", student: "sleepy-town",
    description: "The class hears the town music and shows if it is quiet or loud.",
    teaches: "Dynamics: hearing quiet (piano) and loud (forte) music.",
    levels: ["Very clear", "Medium", "Tricky"] },
  { key: "notes", title: "Note Reading", concept: "reading", emoji: "🎼", color: "#DDEBFF", student: "note-reading",
    description: "A note appears on the staff. The class shows 1 to 4 fingers for its letter name.",
    teaches: "Reading notes on the treble staff, then the bass staff.",
    levels: ["C to G", "C to C", "+ high G, bass clef"] },
  { key: "bell", title: "Bell Tree", concept: "melody", emoji: "🔔", color: "#FFF1C9", student: "bell-tree",
    description: "The class splits into colour groups. Each group sings or claps when its bell lights up, and together they play a song.",
    teaches: "Playing a melody together: each group keeps its note and comes in on time.",
    levels: ["3 bells", "4–5 bells", "6 bells"] },
  { key: "bakery", title: "Beat Bakery", concept: "rhythm", emoji: "🍪", color: "#FBE7D3", student: "beat-bakery",
    description: "One rhythm cookie is missing from the tray. The class listens and shows 1, 2 or 3 fingers for the right one.",
    teaches: "Reading and hearing rhythms: ta, ti-ti, ti-ka-ti-ka and rests.",
    levels: ["Last cookie", "Any cookie", "+ ti-ka-ti-ka"] },
  { key: "instr", title: "Instrument Detective", concept: "timbre", emoji: "🎻", color: "#FFE1D6",
    description: "The class hears an instrument and mimes playing the one they think it is.",
    teaches: "Timbre: recognising orchestral instruments and their families by sound.",
    levels: ["2 instruments", "3 instruments", "4 instruments"] },
  { key: "same", title: "Same or Different", concept: "structure", emoji: "👯", color: "#E3F4E1",
    description: "The class hears two short tunes and shows if they are the same or different.",
    teaches: "Musical memory: comparing two phrases, down to one changed note.",
    levels: ["Very different", "2 notes change", "1 note changes"] },
  { key: "long", title: "Long or Short", concept: "duration", emoji: "⏳", color: "#E9E4FF",
    description: "The class hears long or short notes and shows the answer with their arms.",
    teaches: "Duration: hearing long and short notes.",
    levels: ["Very clear", "Medium", "Tricky"] },
  { key: "texture", title: "Solo or Together", concept: "texture", emoji: "👥", color: "#DDEBFF",
    description: "The class hears one instrument alone or many playing together, and shows the answer with their hands.",
    teaches: "Texture: hearing one instrument alone or many together.",
    levels: ["Very clear", "Medium", "Tricky"] },
  { key: "march", title: "March or Waltz", concept: "metre", emoji: "💃", color: "#FFF1C9",
    description: "The class hears music in 2 or in 3 and moves to it: march for 2 beats, sway for 3.",
    teaches: "Metre: feeling music in 2 (march) or in 3 (waltz).",
    levels: ["With drum", "No drum", "Tune only"] },
  { key: "smooth", title: "Smooth or Jumpy", concept: "articulation", emoji: "🌊", color: "#E3F4E1",
    description: "The class hears a tune played smoothly or in short, bouncy notes and moves to match.",
    teaches: "Articulation: legato (smooth) and staccato (short, bouncy).",
    levels: ["Very clear", "Medium", "Tricky"] },
  { key: "hands", title: "Hand Signs", concept: "singing", emoji: "✋", color: "#FFE1D6",
    description: "The class hears do, then a mystery note, and shows its solfège hand sign.",
    teaches: "Solfège: hearing notes from do and showing their hand signs.",
    levels: ["Do mi so", "Do re mi so la", "Do to high do"] },
  { key: "echo", title: "Echo Me", concept: "singing", emoji: "🗣️", color: "#E9E4FF",
    description: "The class hears a short so-mi tune, then a team sings it back with the names and hand signs.",
    teaches: "Singing in tune: echoing so-mi patterns with names and hand signs.",
    levels: ["So mi", "So mi la", "Do re mi so la"] },
  { key: "freeze", title: "Freeze Dance", concept: "pulse", emoji: "🧊", color: "#DDEBFF",
    description: "The class dances to the beat. When the music stops, everyone freezes. The teacher gives points to the best statues.",
    teaches: "Pulse and listening: moving to the beat and stopping with the music.",
    levels: ["Long dances", "Shorter dances", "+ slow and fast"] },
  { key: "drum", title: "World Drum Circle", concept: "world rhythms", emoji: "🥁", color: "#FBE7D3",
    description: "The class hears a drum rhythm of Dum (big, low) and Tak (small, high), then a team plays it back: Dum with a stomp or a thigh pat, Tak with a clap.",
    teaches: "World rhythms: Dum and Tak patterns, Maqsum, Baladi, Saidi, samba and clave.",
    levels: ["4 beats", "Maqsum, Baladi", "Saidi, samba, clave"] },
  { key: "symbol", title: "Symbol Detective", concept: "theory", emoji: "🔍", color: "#FFF1C9",
    description: "A music symbol appears. The class shows 1 to 4 fingers for its meaning, then hears what it sounds like.",
    teaches: "Music symbols: notes, rests, clefs, dynamics, time signatures and Italian terms.",
    levels: ["Notes, rests, clefs", "Dynamics, time signatures", "Italian terms, ♯ ♭ ♮, D.C."] },
  { key: "form", title: "Form Detective", concept: "structure", emoji: "🧩", color: "#E3F4E1",
    description: "The class hears a short piece in sections and shows A and B with their hands while it plays, then picks its form with fingers.",
    teaches: "Form: hearing sections and naming AB, ABA, AABA and rondo.",
    levels: ["AB or ABA", "+ AABA", "+ rondo ABACA"] },
  { key: "highlow", title: "High or Low", concept: "register", emoji: "🙌", color: "#E9E4FF",
    description: "The class hears a note or a short tune and shows if it is high or low (or in the middle) with their whole body.",
    teaches: "Register: hearing high, middle and low sounds.",
    levels: ["Very far apart", "Closer", "+ middle"] },
  { key: "bodyband", title: "Body Band", concept: "ensemble", emoji: "🕺", color: "#FFE1D6",
    description: "The class splits into colour groups, each with its own body-percussion part. The groups come in one by one over a backing track, then everyone plays together.",
    teaches: "Ensemble playing: keeping your own body-percussion part against the others.",
    levels: ["2 parts, ta", "3 parts, + ti-ti", "4 parts, + rests, off-beats"] },
  { key: "garden", title: "Sound Garden", concept: "composing", emoji: "🌻", color: "#E3F4E1", student: "sound-garden",
    description: "The class composes a song together. A student picks a flower for each spot, then everyone hears the song.",
    teaches: "Composing: building a melody together and hearing it back.",
    levels: ["3 flowers", "5 flowers", "8 flowers"] },
];

export const classModeHref = (key: string) => `/class-mode?game=${encodeURIComponent(key)}`;

// The Class Mode game of each student game that has one.
export const CLASS_MODE_OF: Record<string, string> = Object.fromEntries(
  CLASS_MODE_GAMES.filter((g) => g.student).map((g) => [g.student as string, g.key])
);
