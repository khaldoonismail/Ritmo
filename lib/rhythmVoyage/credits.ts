import { STOP_BACKINGS } from "./backing";
import { RHYTHMS, STOPS, stopById } from "./rhythms";
import { SOURCES } from "./sources";
import { BACKING_CREDIT, BACKING_SOUNDS, SOUNDS } from "./sounds";

// Rhythm Voyage for the Credits page (app/credits/page.tsx): each rhythm
// with the source its pattern was copied from, and how the sounds were made.
// Built from the game's own lists, so it always matches the game.

export interface VoyageCredit {
  rhythm: string;
  original: string;
  place: string;
  source: string; // "Title, Author (Publisher)"
  url: string;
  cites?: string;
}

export const VOYAGE_CREDITS: VoyageCredit[] = RHYTHMS.map((r) => {
  const s = SOURCES.find((x) => x.id === r.source);
  if (!s) throw new Error(`Rhythm Voyage: no source for ${r.id}`);
  return {
    rhythm: r.name,
    original: r.original,
    place: stopById(r.stop).region,
    source: `“${s.title}”, ${s.author} (${s.publisher})`,
    url: s.url,
    cites: s.cites,
  };
});

export const VOYAGE_SOUNDS: { name: string; credit: string }[] = [
  ...Object.values(SOUNDS).map((s) => ({ name: s.name, credit: s.credit })),
  ...BACKING_SOUNDS.map((s) => ({ name: `Backing: ${s.name}`, credit: s.credit })),
];

// What the backing band plays at each stop (all Ritmo originals).
export const VOYAGE_BACKINGS: { place: string; part: string; credit: string }[] = STOPS.map((st) => ({
  place: st.region,
  part: STOP_BACKINGS[st.id].describe,
  credit: BACKING_CREDIT,
}));

export const VOYAGE_ABOUT =
  "Traditional rhythms, each copied from the published source named below (read on 4 December 2026) and checked against it automatically. The Arabic rhythms follow MaqamWorld's notation (Johnny Farraj) and the Middle Eastern Rhythms FAQ; the others follow Wikipedia's articles and the books they cite. Every drum is a recording of the real instrument (or the nearest free recording, named below), from CC0 sources and the MIT-licensed FluidR3 SoundFont. The optional Play Along backing is a Ritmo original band part for each region: no Western chords for the Arab world, Turkey and India (a maqam lazma or a tanpura-style drone), ostinatos for West Africa and Japan, and bass with a chord pattern for the Americas.";
