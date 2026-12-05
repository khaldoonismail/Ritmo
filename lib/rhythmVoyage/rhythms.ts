// Rhythm Voyage: the rhythms of the world (stage 1). Every pattern here was
// copied from a published source (lib/rhythmVoyage/sources.ts); the check
// (npm run check:rhythm-voyage) parses each source again and compares.
//
// A rhythm is one cycle of `steps` equal steps (the step is a `unit`
// note: 4 = quarter, 8 = eighth, 16 = sixteenth). Each step holds:
//   D  a low stroke (Dum / Düm / boom / the bass of the tabla: dha, dhin)
//   T  a high stroke (Tak / Tek / chick / tin, ta)
//   t  a soft high stroke (judged like T)
//   X  the one sound of a one-voice rhythm (clave, bell, taiko, bass)
//   -  silence
// `groups` = the counted beats, in steps (2+2+2+3 for 9/8); the circle
// numbers them and the metronome clicks on them.

import { countInClicks, countInLength, type CountClick } from "@/lib/countIn";

export type Level = "easy" | "medium" | "hard";
export type Stroke = "D" | "T" | "t" | "X" | "-";
export type Lane = "low" | "high" | "one";
export type SoundId = "darbuka" | "riq" | "daff" | "claves" | "paila" | "bass" | "kit" | "surdo" | "taiko" | "bell" | "tabla";
export type StopId = "egypt" | "cuba" | "usa" | "gulf" | "brazil" | "argentina" | "jamaica" | "japan" | "turkey" | "syria" | "westafrica" | "india";

export interface Rhythm {
  id: string;
  name: string;
  short?: string; // a shorter name for the passport stamp
  original: string; // its name in the original language / script
  originalLang: "ar" | "tr" | "es" | "pt" | "en" | "ja" | "hi";
  stop: StopId;
  level: Level;
  meter: [number, number]; // time signature
  bars: number; // bars in one cycle
  unit: 4 | 8 | 16;
  pattern: string; // one character per step
  groups: number[]; // counted beats, in steps
  stepsPerBeat: number; // how many steps the tempo's beat holds
  bpm: number; // the usual tempo (beats per minute)
  // Words to say. Per stroke type, or one per hit (taiko, tabla).
  say: Partial<Record<"D" | "T" | "X", string>>;
  sayEach?: string[];
  sound: SoundId;
  instrument: string;
  instrumentOriginal?: string;
  fact: string;
  source: string; // id in sources.ts
}

const ARAB = { D: "Dum", T: "Tak" };
const BOOM = { D: "boom", T: "chick" };

export const RHYTHMS: Rhythm[] = [
  // ---- Easy -----------------------------------------------------------------------------
  {
    id: "maqsum",
    name: "Maqsum",
    original: "مقسوم",
    originalLang: "ar",
    stop: "egypt",
    level: "easy",
    meter: [4, 4],
    bars: 1,
    unit: 8,
    pattern: "DT-TD-T-",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 96,
    say: ARAB,
    sound: "darbuka",
    instrument: "Darbuka, a goblet-shaped drum",
    instrumentOriginal: "دربكة",
    fact: "“Maqsum” means “divided” in Arabic. It is one of the most played rhythms in Egyptian music.",
    source: "mw-maqsum",
  },
  {
    id: "baladi",
    name: "Baladi",
    original: "بلدي",
    originalLang: "ar",
    stop: "egypt",
    level: "easy",
    meter: [4, 4],
    bars: 1,
    unit: 8,
    pattern: "DD-TD-T-",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 92,
    say: ARAB,
    sound: "darbuka",
    instrument: "Darbuka, a goblet-shaped drum",
    instrumentOriginal: "دربكة",
    fact: "Baladi starts with two Dums in a row. It is also called Masmudi Saghir, the “little Masmudi”.",
    source: "mw-baladi",
  },
  {
    id: "clave",
    short: "Son clave",
    name: "Son clave 3-2",
    original: "clave de son",
    originalLang: "es",
    stop: "cuba",
    level: "easy",
    meter: [4, 4],
    bars: 1,
    unit: 16,
    pattern: "X--X--X---X-X---",
    groups: [4, 4, 4, 4],
    stepsPerBeat: 4,
    bpm: 92,
    say: { X: "clack" },
    sound: "claves",
    instrument: "Claves, two hard wooden sticks",
    instrumentOriginal: "claves",
    fact: "Three hits, then two: the clave holds the whole band together in Cuban music.",
    source: "wp-clave",
  },
  {
    id: "rock",
    name: "Rock beat",
    original: "rock beat",
    originalLang: "en",
    stop: "usa",
    level: "easy",
    meter: [4, 4],
    bars: 1,
    unit: 8,
    pattern: "D-T-D-T-",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 100,
    say: BOOM,
    sound: "kit",
    instrument: "Drum kit: bass drum (boom) and snare (chick)",
    fact: "Bass drum on 1 and 3, snare on 2 and 4. The snare on 2 and 4 is called the backbeat.",
    source: "wp-rock",
  },
  // ---- Medium ---------------------------------------------------------------------------
  {
    id: "saidi",
    name: "Saidi",
    original: "صعيدي",
    originalLang: "ar",
    stop: "egypt",
    level: "medium",
    meter: [4, 4],
    bars: 1,
    unit: 8,
    pattern: "DT-DD-T-",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 96,
    say: ARAB,
    sound: "darbuka",
    instrument: "Darbuka, a goblet-shaped drum",
    instrumentOriginal: "دربكة",
    fact: "Saidi is named after the Sa'id, the south of Egypt along the Nile. Listen for the two Dums in the middle.",
    source: "mw-saidi",
  },
  {
    id: "malfuf",
    name: "Malfuf",
    original: "ملفوف",
    originalLang: "ar",
    stop: "egypt",
    level: "medium",
    meter: [2, 4],
    bars: 1,
    unit: 16,
    pattern: "D--T--T-",
    groups: [4, 4],
    stepsPerBeat: 4,
    bpm: 84,
    say: ARAB,
    sound: "darbuka",
    instrument: "Darbuka, a goblet-shaped drum",
    instrumentOriginal: "دربكة",
    fact: "Malfuf means “wrapped” in Arabic. It is short and quick: only two beats, long-long-short.",
    source: "mw-malfuf",
  },
  {
    id: "ayyub",
    name: "Ayyub",
    original: "أيوب",
    originalLang: "ar",
    stop: "egypt",
    level: "medium",
    meter: [2, 4],
    bars: 1,
    unit: 8,
    pattern: "D-DT",
    groups: [2, 2],
    stepsPerBeat: 2,
    bpm: 96,
    say: ARAB,
    sound: "darbuka",
    instrument: "Darbuka, a goblet-shaped drum",
    instrumentOriginal: "دربكة",
    fact: "Ayyub is only two beats long and goes round and round, like a heartbeat.",
    source: "mw-ayyub",
  },
  {
    id: "khaliji",
    name: "Khaliji",
    original: "خليجي",
    originalLang: "ar",
    stop: "gulf",
    level: "medium",
    meter: [2, 4],
    bars: 1,
    unit: 16,
    pattern: "D--D--T-",
    groups: [4, 4],
    stepsPerBeat: 4,
    bpm: 72,
    say: ARAB,
    sound: "daff",
    instrument: "Frame drum",
    instrumentOriginal: "دف",
    fact: "Khaliji means “from the Gulf”. There it is also called Saudi, and it is often played slowly.",
    source: "jas-khaliji",
  },
  {
    id: "samba",
    name: "Samba",
    original: "samba",
    originalLang: "pt",
    stop: "brazil",
    level: "medium",
    meter: [2, 4],
    bars: 2,
    unit: 8,
    pattern: "T-D-T-D-",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 96,
    say: BOOM,
    sound: "surdo",
    instrument: "Surdo, the big bass drums of a samba band",
    instrumentOriginal: "surdo",
    fact: "Two surdos talk: the smaller one plays on 1, the biggest and deepest answers on 2. The whole band follows it.",
    source: "wp-samba",
  },
  {
    id: "habanera",
    name: "Habanera",
    original: "habanera",
    originalLang: "es",
    stop: "cuba",
    level: "medium",
    meter: [2, 4],
    bars: 1,
    unit: 16,
    pattern: "X--XX-X-",
    groups: [4, 4],
    stepsPerBeat: 4,
    bpm: 72,
    say: { X: "boom" },
    sound: "paila",
    instrument: "Paila (Cuban timbales), with the bass of the piano",
    instrumentOriginal: "paila",
    fact: "Habanera means “from Havana”, the capital of Cuba. Bizet used this rhythm in his opera Carmen.",
    source: "wp-habanera",
  },
  {
    id: "tango",
    name: "Tango",
    original: "tango",
    originalLang: "es",
    stop: "argentina",
    level: "medium",
    meter: [4, 4],
    bars: 1,
    unit: 8,
    pattern: "X--X--X-",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 100,
    say: { X: "boom" },
    sound: "bass",
    instrument: "Double bass and bandoneón (a squeeze-box)",
    instrumentOriginal: "contrabajo y bandoneón",
    fact: "Tango grew up in Argentina and Uruguay. Long, long, short: three-three-two.",
    source: "wp-tango",
  },
  {
    id: "onedrop",
    name: "One drop",
    original: "one drop",
    originalLang: "en",
    stop: "jamaica",
    level: "medium",
    meter: [4, 4],
    bars: 1,
    unit: 8,
    pattern: "TTDTTTDT",
    groups: [2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 76,
    say: BOOM,
    sound: "kit",
    instrument: "Drum kit: bass drum and rim click (boom), cymbal (chick)",
    fact: "The reggae one drop leaves beat one empty: the drum “drops” in later. Bob Marley's band made it famous.",
    source: "wp-onedrop",
  },
  {
    id: "taiko",
    name: "Taiko",
    original: "太鼓",
    originalLang: "ja",
    stop: "japan",
    level: "medium",
    meter: [4, 4],
    bars: 3,
    unit: 8,
    pattern: "X---XXX-" + "X---X-X-" + "XXX---X-",
    groups: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    stepsPerBeat: 2,
    bpm: 100,
    say: { X: "don" },
    sayEach: ["Don", "do", "ko", "don", "don", "don", "kon", "do", "ko", "don", "don"],
    sound: "taiko",
    instrument: "Taiko, a big Japanese drum",
    instrumentOriginal: "太鼓",
    fact: "Taiko players learn by saying the rhythm out loud: “Don” for a deep hit, “doko” for two quick ones. This is called kuchi shōga.",
    source: "wp-taiko",
  },
  // ---- Hard -----------------------------------------------------------------------------
  {
    id: "karsilama",
    name: "Karşılama",
    original: "Karşılama",
    originalLang: "tr",
    stop: "turkey",
    level: "hard",
    meter: [9, 8],
    bars: 1,
    unit: 8,
    pattern: "D-T-D-TTt",
    groups: [2, 2, 2, 3],
    stepsPerBeat: 2,
    bpm: 104,
    say: { D: "Düm", T: "Tek" },
    sound: "darbuka",
    instrument: "Darbuka, a goblet-shaped drum",
    instrumentOriginal: "darbuka",
    fact: "Karşılama means “welcoming” in Turkish. Count 1-2, 1-2, 1-2, 1-2-3: it is danced at weddings and festivals.",
    source: "jas-karsilama",
  },
  {
    id: "samai",
    short: "Sama'i",
    name: "Sama'i thaqil",
    original: "سماعي ثقيل",
    originalLang: "ar",
    stop: "syria",
    level: "hard",
    meter: [10, 8],
    bars: 1,
    unit: 8,
    pattern: "D--T-DDT--",
    groups: [3, 2, 2, 3],
    stepsPerBeat: 1,
    bpm: 160,
    say: ARAB,
    sound: "riq",
    instrument: "Riq, a small frame drum with jingles",
    instrumentOriginal: "رق",
    fact: "Ten beats long: 3 + 2 + 2 + 3. It is used for an old kind of sung poem, the muwashshah, much loved in Aleppo.",
    source: "mw-samai",
  },
  {
    id: "bell",
    short: "Bell 12/8",
    name: "12/8 bell pattern",
    original: "12/8",
    originalLang: "en",
    stop: "westafrica",
    level: "hard",
    meter: [12, 8],
    bars: 1,
    unit: 8,
    pattern: "X-X-XX-X-X-X",
    groups: [3, 3, 3, 3],
    stepsPerBeat: 3,
    bpm: 66,
    say: { X: "ding" },
    sound: "bell",
    instrument: "Iron bell, struck with a stick",
    fact: "Seven strokes over twelve pulses: this bell pattern is the most used key pattern in Africa south of the Sahara.",
    source: "wp-bell",
  },
  {
    id: "teental",
    name: "Teental",
    original: "तीन ताल",
    originalLang: "hi",
    stop: "india",
    level: "hard",
    meter: [16, 4],
    bars: 1,
    unit: 4,
    pattern: "DDDDDDDDDTTTTDDD",
    groups: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    stepsPerBeat: 1,
    bpm: 112,
    say: { D: "dha", T: "ta" },
    sayEach: ["dha", "dhin", "dhin", "dha", "dha", "dhin", "dhin", "dha", "dha", "tin", "tin", "ta", "ta", "dhin", "dhin", "dha"],
    sound: "tabla",
    instrument: "Tabla, a pair of drums",
    instrumentOriginal: "तबला",
    fact: "Teen means three: clap on beats 1, 5 and 13 and wave on beat 9. The words (dha, dhin, tin, ta) are called bols.",
    source: "wp-teental",
  },
];

export const LEVEL_ORDER: Level[] = ["easy", "medium", "hard"];
export const LEVEL_LABEL: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const rhythmById = (id: string) => RHYTHMS.find((r) => r.id === id) ?? null;
// The rhythms a level can play: its own and the easier ones.
export const rhythmsUpTo = (level: Level) => RHYTHMS.filter((r) => LEVEL_ORDER.indexOf(r.level) <= LEVEL_ORDER.indexOf(level));
export const isOpen = (r: Rhythm, level: Level) => LEVEL_ORDER.indexOf(r.level) <= LEVEL_ORDER.indexOf(level);

// ---- the map -------------------------------------------------------------------------------

export interface Stop {
  id: StopId;
  place: string;
  region: string; // longer name on the stop card
  lon: number;
  lat: number;
  dx: number; // the stage marker's offset from the place, in marker sizes
  dy: number;
  sound: SoundId; // the drum drawn on its stage
}

export const STOPS: Stop[] = [
  { id: "egypt", place: "Egypt", region: "Egypt & the Arab world", lon: 31, lat: 30, dx: -0.2, dy: 1.15, sound: "darbuka" },
  { id: "cuba", place: "Cuba", region: "Cuba", lon: -79, lat: 22, dx: 0.6, dy: -1.15, sound: "claves" },
  { id: "usa", place: "USA & UK", region: "USA & UK", lon: -90, lat: 36, dx: -0.4, dy: -1.1, sound: "kit" },
  { id: "gulf", place: "The Gulf", region: "The Arabian Gulf", lon: 51, lat: 25, dx: 0.9, dy: 0.55, sound: "daff" },
  { id: "brazil", place: "Brazil", region: "Brazil", lon: -43, lat: -22, dx: 1.3, dy: -0.2, sound: "surdo" },
  { id: "argentina", place: "Argentina", region: "Argentina", lon: -58, lat: -34, dx: -1.2, dy: 0.3, sound: "bass" },
  { id: "jamaica", place: "Jamaica", region: "Jamaica", lon: -77, lat: 18, dx: -0.9, dy: 0.65, sound: "kit" },
  { id: "japan", place: "Japan", region: "Japan", lon: 139, lat: 36, dx: -0.55, dy: -1.0, sound: "taiko" },
  { id: "turkey", place: "Türkiye", region: "Türkiye", lon: 33, lat: 39, dx: -0.95, dy: -0.9, sound: "darbuka" },
  { id: "syria", place: "Syria", region: "Syria (Aleppo)", lon: 37, lat: 35, dx: 0.75, dy: -1.05, sound: "riq" },
  { id: "westafrica", place: "West Africa", region: "West Africa", lon: -1, lat: 7, dx: -0.75, dy: 0.75, sound: "bell" },
  { id: "india", place: "India", region: "India", lon: 78, lat: 22, dx: 0.35, dy: 1.0, sound: "tabla" },
];
export const stopById = (id: StopId) => STOPS.find((s) => s.id === id)!;
export const rhythmsAt = (id: StopId) => RHYTHMS.filter((r) => r.stop === id);

// ---- timing --------------------------------------------------------------------------------

export const stepSeconds = (r: Rhythm, bpm: number) => 60 / bpm / r.stepsPerBeat;
export const cycleSeconds = (r: Rhythm, bpm: number) => r.pattern.length * stepSeconds(r, bpm);
export const isHit = (s: string) => s !== "-";
export const laneOf = (s: string): Lane => (s === "D" ? "low" : s === "X" ? "one" : "high");
export const voices = (r: Rhythm): 1 | 2 => (r.pattern.includes("X") ? 1 : 2);

export interface Hit {
  index: number; // nth hit of the cycle
  step: number;
  stroke: Stroke;
  lane: Lane;
  word: string; // the syllable to say
}

export function hitsOf(r: Rhythm): Hit[] {
  const out: Hit[] = [];
  for (let i = 0; i < r.pattern.length; i++) {
    const s = r.pattern[i] as Stroke;
    if (!isHit(s)) continue;
    const n = out.length;
    const key = s === "t" ? "T" : (s as "D" | "T" | "X");
    out.push({ index: n, step: i, stroke: s, lane: laneOf(s), word: r.sayEach?.[n] ?? r.say[key] ?? "" });
  }
  return out;
}

// The step each counted beat starts on.
export function beatStarts(r: Rhythm): number[] {
  const out: number[] = [];
  let s = 0;
  for (const g of r.groups) {
    out.push(s);
    s += g;
  }
  return out;
}

// The tempo range offered by the slider (a little slower to a little faster).
export const tempoRange = (r: Rhythm) => ({ min: Math.round(r.bpm * 0.6), max: Math.round(r.bpm * 1.25) });
export const clampTempo = (r: Rhythm, bpm: number) => {
  const { min, max } = tempoRange(r);
  return Math.max(min, Math.min(max, Math.round(bpm)));
};
// Learn's "try it slowly" and Practice start here.
export const slowTempo = (r: Rhythm) => tempoRange(r).min;

// Steps in one bar of the time signature: an eighth is one step in x/8
// (9/8, 10/8, 12/8); a quarter is `stepsPerBeat` steps in x/4.
export const barSteps = (r: Rhythm) => (r.meter[1] === 8 ? r.meter[0] : r.meter[0] * r.stepsPerBeat);

// The main beats of the first bar, in steps (9/8: 2 2 2 3; 2/4: 2 2).
export function barBeats(r: Rhythm): number[] {
  const out: number[] = [];
  let s = 0;
  for (const g of r.groups) {
    if (s >= barSteps(r)) break;
    out.push(g);
    s += g;
  }
  return s === barSteps(r) ? out : r.groups;
}

// The count-in (lib/countIn.ts): a click on each main beat of one bar, in
// seconds, the rhythm starting at 0.
export const countInFor = (r: Rhythm, bpm: number): CountClick[] => countInClicks(barBeats(r).map((g) => g * stepSeconds(r, bpm)));
// How many clicks the count-in has (the beat lights show that many).
export const countInBeats = (r: Rhythm) => countInFor(r, r.bpm).length;
export const countInSeconds = (r: Rhythm, bpm: number) => countInLength(countInFor(r, bpm));

// ---- judging (Rhythm Jump's windows and stars, lib/rhythmJump.ts) --------------------------

export type Rating = "perfect" | "good" | "miss";
export const WINDOWS: Record<Level, { perfect: number; good: number }> = {
  easy: { perfect: 0.09, good: 0.18 },
  medium: { perfect: 0.075, good: 0.15 },
  hard: { perfect: 0.07, good: 0.14 },
};

// Windows (seconds either side) for each hit, kept under 45 % of the gap to
// the neighbouring hits (also across the cycle's end) so a tap never counts
// for two hits.
export function hitWindows(r: Rhythm, bpm: number, level: Level): { perfect: number; good: number }[] {
  const sp = stepSeconds(r, bpm);
  const hits = hitsOf(r);
  const cyc = r.pattern.length;
  const w = WINDOWS[level];
  return hits.map((h, i) => {
    const prev = hits[(i - 1 + hits.length) % hits.length].step;
    const next = hits[(i + 1) % hits.length].step;
    const before = hits.length === 1 ? cyc : (h.step - prev + cyc) % cyc || cyc;
    const after = hits.length === 1 ? cyc : (next - h.step + cyc) % cyc || cyc;
    const cap = 0.45 * Math.min(before, after) * sp;
    const good = Math.min(w.good, cap);
    return { perfect: Math.min(w.perfect, good * 0.6), good };
  });
}

export function rate(offset: number, win: { perfect: number; good: number }): Rating {
  const d = Math.abs(offset);
  return d <= win.perfect ? "perfect" : d <= win.good ? "good" : "miss";
}

export type TapLane = "low" | "high";
export type TapResult =
  | { kind: "hit"; hit: number; offset: number; rating: Rating; wrongDrum: boolean }
  | { kind: "extra" }
  | { kind: "ignore" };

// One tap at `rel` seconds from the cycle's start (device delay already
// taken off). `done[i]` = hit i already judged. A one-voice rhythm takes
// either pad; on a two-voice rhythm the other drum is "wrong drum" (a miss).
export function judgeTap(r: Rhythm, bpm: number, level: Level, rel: number, lane: TapLane, done: boolean[]): TapResult {
  const sp = stepSeconds(r, bpm);
  const total = r.pattern.length * sp;
  const wins = hitWindows(r, bpm, level);
  const hits = hitsOf(r);
  if (rel < -wins[0].good - 0.05 || rel > total + 0.05) return { kind: "ignore" };
  let best = -1;
  let bestD = Infinity;
  hits.forEach((h, i) => {
    if (done[i]) return;
    const d = rel - h.step * sp;
    if (Math.abs(d) <= wins[i].good && Math.abs(d) < Math.abs(bestD)) {
      best = i;
      bestD = d;
    }
  });
  if (best < 0) return { kind: "extra" };
  const h = hits[best];
  const wrongDrum = h.lane !== "one" && h.lane !== lane;
  return { kind: "hit", hit: best, offset: bestD, rating: wrongDrum ? "miss" : rate(bestD, wins[best]), wrongDrum };
}

export const RATING_POINTS: Record<Rating, number> = { perfect: 1, good: 0.6, miss: 0 };
export const EXTRA_PENALTY = 0.25;

export function accuracy(ratings: Rating[], extras: number): number {
  if (ratings.length === 0) return 0;
  const sum = ratings.reduce((a, x) => a + RATING_POINTS[x], 0) - extras * EXTRA_PENALTY;
  return Math.max(0, Math.min(1, sum / ratings.length));
}
export function starsFor(acc: number): 1 | 2 | 3 {
  return acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : 1;
}

// ---- settings ------------------------------------------------------------------------------

export type Mode = "learn" | "echo" | "play" | "name";
export const MODE_LABEL: Record<Mode, string> = { learn: "Learn", echo: "Echo", play: "Play Along", name: "Name it" };
export const MODES: Mode[] = ["learn", "echo", "play", "name"];
export const modeOpen = (m: Mode, level: Level) => m !== "name" || level !== "easy";
export const PLAY_ALONG_CYCLES = 8;
export const ROUND_CHOICES = [5, 10, 15] as const;

export interface VoyageSettings {
  where: "practice" | "class";
  level: Level;
  rounds: 5 | 10 | 15;
  scoring: "practice" | "timed";
  syllables: boolean;
  notation: boolean;
  backing: boolean;
}

export function normalizeSettings(s: Partial<VoyageSettings> | null | undefined): VoyageSettings {
  const v = s ?? {};
  return {
    where: v.where === "class" ? "class" : "practice",
    level: v.level === "medium" || v.level === "hard" ? v.level : "easy",
    rounds: v.rounds === 5 || v.rounds === 15 ? v.rounds : 10,
    scoring: v.scoring === "practice" ? "practice" : "timed",
    syllables: v.syllables !== false,
    notation: v.notation !== false,
    backing: v.backing !== false,
  };
}

// "Name that rhythm": the choices for one question (the answer plus up to
// three others of the level, all different), shuffled.
export function nameChoices(answer: Rhythm, level: Level, rnd: () => number = Math.random): Rhythm[] {
  const pool = rhythmsUpTo(level).filter((r) => r.id !== answer.id);
  const others: Rhythm[] = [];
  while (others.length < 3 && pool.length) others.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  const all = [answer, ...others];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}
