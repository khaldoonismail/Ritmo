import { SONGS } from "./songs";
import { SOURCES } from "./sources";

// Rainbow Stage's songs for the Credits page (app/credits/page.tsx): each
// title with the book and Project Gutenberg eBook it was copied from, or
// "Ritmo original (composed for Ritmo)" for the songs written for Ritmo.
// Built from the song and source lists, so it always matches the game.

export interface StageCredit {
  title: string;
  source: string;
  origin: "traditional" | "public-domain" | "original";
  reference: string;
}

export const RITMO_ORIGINAL = "Ritmo original (composed for Ritmo)";

export const STAGE_CREDITS: StageCredit[] = SONGS.map((s) => {
  if (s.origin === "ritmo") return { title: s.title, source: RITMO_ORIGINAL, origin: "original", reference: RITMO_ORIGINAL };
  const src = SOURCES.find((x) => x.id === s.id);
  if (!src) throw new Error(`Rainbow Stage: no source for ${s.id}`);
  const book = `${src.author}, ${src.book}${src.year ? ` (${src.year})` : ""}`;
  return {
    title: s.title,
    source: src.origin === "traditional" ? "Traditional" : `Music by ${src.composer}`,
    origin: src.origin,
    reference: `${book}, "${src.sourceTitle}"; Project Gutenberg eBook #${src.ebook} (MusicXML ${src.file})`,
  };
});

export const STAGE_ABOUT =
  "Traditional songs from Walter Crane's picture books The Baby's Opera (1877) and The Baby's Bouquet (1878) and from Chansons de France pour les petits Français (accompaniments by J.-B. Weckerlin), and All for Baby (music by Cornelia C. Roeske, 1893), all public domain, and six Ritmo originals composed for Ritmo for the first recorder notes (Morning Bell, Little Waltz, Marching Ants, Echo Hill, Sleepy Moon, Dancing Feet). Each public-domain melody was copied note for note from Project Gutenberg's MusicXML transcription of the book, then moved into a key that fits the classroom instruments; the bass, chord and rhythm parts are our own.";
