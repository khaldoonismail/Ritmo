// The count-in before the music, shared by every game that counts in
// (Rhythm Voyage, Rainbow Stage, Rhythm Jump, Beat Bakery).
//
// It always follows the music: one click on each main beat of one bar, in
// the music's own tempo and metre (4 in 4/4, 3 in 3/4, 2 in 2/4, 2
// dotted-quarter beats in 6/8), the first click accented, and the music's
// first beat one beat after the last click. Uneven bars (9/8 as 2+2+2+3,
// 10/8 as 3+2+2+3) click on their real main beats, so each click lasts as
// long as that beat. A bar of more than MAX_BAR_COUNT beats (Teental's 16)
// counts only its last READY_COUNT beats: a short "ready" count, still in
// the real tempo.
//
// Times are in whatever unit the game uses (seconds, quarter notes,
// steps); the music's first beat is at 0, so the clicks are at negative
// times.

export const MAX_BAR_COUNT = 6;
export const READY_COUNT = 4;

export interface CountClick {
  at: number; // when it sounds (the music starts at 0)
  len: number; // the beat it counts (the time to the next click, or to the music)
  accent: boolean; // beat 1 of the count-in
  count: number; // its number on the beat lights, 1-based
}

// `beatLens`: the lengths of the main beats of one bar.
export function countInClicks(beatLens: number[]): CountClick[] {
  const lens = beatLens.length > MAX_BAR_COUNT ? beatLens.slice(-READY_COUNT) : beatLens;
  let at = -lens.reduce((a, b) => a + b, 0);
  return lens.map((len, i) => {
    const k = { at, len, accent: i === 0, count: i + 1 };
    at += len;
    return k;
  });
}

// `n` even beats of `beat` each.
export const evenCountIn = (n: number, beat: number) => countInClicks(Array<number>(n).fill(beat));

// How long the count-in lasts (from its first click to the music).
export const countInLength = (clicks: CountClick[]) => (clicks.length ? -clicks[0].at : 0);

// The beat light to show at `t` (the same unit; the music starts at 0):
// the click that has sounded last, 1-based; 0 before the first click or
// once the music has started.
export function countNumberAt(clicks: CountClick[], t: number): number {
  let n = 0;
  for (const k of clicks) if (t >= k.at - 1e-6) n = k.count;
  return t >= -1e-6 ? 0 : n;
}
