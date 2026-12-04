import type { SoundId, StopId } from "./rhythms";

// Rhythm Voyage's sounds and their credits. Stage 1 uses no recordings at
// all: every drum is synthesised in the browser (Web Audio, made for
// Ritmo), so there is no sample licence to follow. Each instrument says
// how its two strokes are made; the Credits page lists them.

export interface SoundInfo {
  id: SoundId;
  name: string;
  low: string; // the Dum / boom stroke
  high: string; // the Tak / chick stroke
  credit: string;
}

export const SYNTH_CREDIT = "Synthesised in the browser for Ritmo (Web Audio); no recordings used";

export const SOUNDS: Record<SoundId, SoundInfo> = {
  darbuka: { id: "darbuka", name: "Darbuka", low: "a deep falling tone with a soft thump", high: "a short, bright click of filtered noise", credit: SYNTH_CREDIT },
  riq: { id: "riq", name: "Riq", low: "a round skin tone", high: "a skin tap with jingles (high noise)", credit: SYNTH_CREDIT },
  daff: { id: "daff", name: "Frame drum", low: "a low, open skin tone", high: "a dry slap near the rim", credit: SYNTH_CREDIT },
  claves: { id: "claves", name: "Claves", low: "a wooden click", high: "a wooden click", credit: SYNTH_CREDIT },
  paila: { id: "paila", name: "Paila", low: "a ringing metal-shell drum", high: "a rim click", credit: SYNTH_CREDIT },
  bass: { id: "bass", name: "Double bass", low: "a plucked low string", high: "a plucked low string", credit: SYNTH_CREDIT },
  kit: { id: "kit", name: "Drum kit", low: "a bass drum (falling sine)", high: "a snare / cymbal (noise)", credit: SYNTH_CREDIT },
  surdo: { id: "surdo", name: "Surdo", low: "a very deep drum", high: "a slightly higher deep drum", credit: SYNTH_CREDIT },
  taiko: { id: "taiko", name: "Taiko", low: "a big, deep boom", high: "a rim tap", credit: SYNTH_CREDIT },
  bell: { id: "bell", name: "Iron bell", low: "a ringing metal tone", high: "a ringing metal tone", credit: SYNTH_CREDIT },
  tabla: { id: "tabla", name: "Tabla", low: "the low drum's bending boom with the ringing high drum", high: "the high drum's ringing tone alone", credit: SYNTH_CREDIT },
};

// The optional backing: a soft drone (and a quiet pulse) per region, made
// up for Ritmo. Root note (MIDI) and the interval above it.
export interface Backing {
  root: number;
  above: number; // semitones
  colour: "warm" | "bright" | "hollow";
  credit: string;
}
export const BACKING_CREDIT = "Ritmo original (a drone made for Ritmo, synthesised)";
export const BACKINGS: Record<StopId, Backing> = {
  egypt: { root: 50, above: 7, colour: "warm", credit: BACKING_CREDIT },
  gulf: { root: 48, above: 7, colour: "warm", credit: BACKING_CREDIT },
  syria: { root: 50, above: 7, colour: "warm", credit: BACKING_CREDIT },
  turkey: { root: 52, above: 7, colour: "warm", credit: BACKING_CREDIT },
  cuba: { root: 48, above: 4, colour: "bright", credit: BACKING_CREDIT },
  usa: { root: 45, above: 7, colour: "bright", credit: BACKING_CREDIT },
  brazil: { root: 50, above: 4, colour: "bright", credit: BACKING_CREDIT },
  argentina: { root: 45, above: 3, colour: "warm", credit: BACKING_CREDIT },
  jamaica: { root: 47, above: 4, colour: "bright", credit: BACKING_CREDIT },
  japan: { root: 50, above: 5, colour: "hollow", credit: BACKING_CREDIT },
  westafrica: { root: 48, above: 7, colour: "hollow", credit: BACKING_CREDIT },
  india: { root: 49, above: 7, colour: "warm", credit: BACKING_CREDIT },
};
