import { RHYTHMS, stopById } from "./rhythms";
import { SOURCES } from "./sources";
import { BACKING_CREDIT, SOUNDS } from "./sounds";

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
  { name: "Backing drones", credit: BACKING_CREDIT },
];

export const VOYAGE_ABOUT =
  "Traditional rhythms, each copied from the published source named below (read on 4 December 2026) and checked against it automatically. The Arabic rhythms follow MaqamWorld's notation (Johnny Farraj) and the Middle Eastern Rhythms FAQ; the others follow Wikipedia's articles and the books they cite. Every sound is synthesised in the browser for Ritmo, and the optional backing drones are Ritmo originals.";
