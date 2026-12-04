import type { SampleSetId } from "@/lib/instrumentSamples";
import type { SoundId } from "./rhythms";

// Rhythm Voyage's sounds and their credits. Every stroke is a recording of
// the real instrument (or, where no free recording exists, the nearest one,
// said so below), from CC0 or MIT sources; licences in
// public/sounds/instruments/CREDITS.md. Until a recording loads, the game
// synthesises the stroke (components/rhythmVoyage/audio.ts).

export interface SoundInfo {
  id: SoundId;
  name: string;
  low: string; // the Dum / boom stroke
  high: string; // the Tak / chick stroke
  sets: SampleSetId[]; // the sample sets it plays (lib/sampleSets.ts)
  credit: string;
}

export const VCSL = "Versilian Community Sample Library (VCSL), Versilian Studios, CC0";
export const VSCO = "Versilian Studios Chamber Orchestra 2 Community Edition (VSCO 2 CE), CC0";
export const FLUID = "FluidR3_GM SoundFont, Frank Wen, MIT licence";
export const freesound = (who: string, ids: string) => `Freesound, ${who} (${ids}), CC0`;

export const SOUNDS: Record<SoundId, SoundInfo> = {
  darbuka: { id: "darbuka", name: "Darbuka", low: "a recorded Dum (centre of the skin)", high: "a recorded Tak (the rim)", sets: ["darbuka"], credit: VCSL },
  riq: { id: "riq", name: "Riq", low: "a small frame drum's skin with the jingles", high: "a tambourine's jingles (the nearest free recording to a riq)", sets: ["riq"], credit: VCSL },
  daff: { id: "daff", name: "Frame drum", low: "a bendir's düm", high: "a bendir's tek", sets: ["daff"], credit: freesound("barisbozkurt, CompMusic project, played by Eren Ergen", "#140291") },
  claves: { id: "claves", name: "Claves", low: "claves", high: "claves", sets: ["claves"], credit: VCSL },
  paila: { id: "paila", name: "Paila", low: "the timbales' low drum (hembra)", high: "a rimshot", sets: ["paila"], credit: freesound("Sassaby", "#533094, #533095, #533089") },
  bass: { id: "bass", name: "Double bass", low: "a plucked double bass (E)", high: "a plucked double bass (E)", sets: ["bass"], credit: VSCO },
  kit: { id: "kit", name: "Drum kit", low: "a bass drum", high: "a snare drum with a closed hi-hat", sets: ["kit"], credit: VCSL },
  surdo: { id: "surdo", name: "Surdo", low: "a deep surdo hit", high: "the same hit, a little higher (the answering drum)", sets: ["surdo"], credit: freesound("Sassaby", "#511275") },
  taiko: { id: "taiko", name: "Taiko", low: "a taiko's don", high: "a stick on a drum's rim (ka)", sets: ["taiko"], credit: `${FLUID} (taiko); ${VCSL} (rim)` },
  bell: { id: "bell", name: "Iron bell", low: "an agogô bell's low bell (the nearest free recording to a gankogui)", high: "its high bell", sets: ["bell"], credit: VCSL },
  tabla: { id: "tabla", name: "Tabla", low: "the bayan's ke with the dayan's ringing tun (no free recording of an open ge exists)", high: "the dayan's na", sets: ["tabla"], credit: freesound("mmiron, \u201ctabla bols\u201d pack", "#130419, #130421, #130423, #130429") },
};

// The optional Play Along backing band (lib/rhythmVoyage/backing.ts):
// Ritmo original parts, played on these recordings.
export const BACKING_CREDIT = "Ritmo original parts (composed for Ritmo), played on recorded instruments";
export const BACKING_SOUNDS: { name: string; credit: string }[] = [
  { name: "Double bass (pizzicato)", credit: VSCO },
  { name: "Psaltery, plucked (for the qanun-style lazma)", credit: VCSL },
  { name: "Balafon", credit: VCSL },
  { name: "Nylon-string guitar", credit: FLUID },
  { name: "Koto", credit: FLUID },
  { name: "Sitar strings (for the tanpura-style drone)", credit: FLUID },
];
