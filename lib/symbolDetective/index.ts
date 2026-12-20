import { ART, SYMS, symArt } from "./art";

// Symbol Detective's symbols for the site's own pages: the same symbols,
// names, meanings and pictures as Class Mode (copied in ./art.ts).
// Safe for browser and server code.

export type NoteNames = "uk" | "us";

export interface SymbolInfo {
  id: string;
  // With {Crotchet}-style placeholders for note names; see symbolText.
  name: string;
  meaning: string;
  explanation: string;
  // Symbols with the same `near` are never offered together (too alike).
  near?: string;
  group: number;
}

interface RawSym {
  id: string;
  n: string;
  m: string;
  e: string;
  near?: string;
}

export const SYMBOL_GROUPS: string[] = ["Notes, rests and clefs", "Dynamics and markings", "Tempo words and signs"];

export const SYMBOLS: SymbolInfo[] = (SYMS as RawSym[][]).flatMap((group, g) =>
  group.map((s) => ({ id: s.id, name: s.n, meaning: s.m, explanation: s.e, near: s.near, group: g }))
);

export const symbolById = (id: string): SymbolInfo | null => SYMBOLS.find((s) => s.id === id) ?? null;
export const isSymbolId = (id: unknown): id is string => typeof id === "string" && id in (ART as Record<string, unknown>);

const NN: Record<NoteNames, Record<string, string>> = {
  uk: { semibreve: "semibreve", minim: "minim", crotchet: "crotchet", quaver: "quaver", semiquaver: "semiquaver" },
  us: { semibreve: "whole note", minim: "half note", crotchet: "quarter note", quaver: "eighth note", semiquaver: "sixteenth note" },
};
const NRS: Record<string, string> = { semibreve: "whole", minim: "half", crotchet: "quarter", quaver: "eighth", semiquaver: "sixteenth" };

// "{Crotchet} rest" -> "Crotchet rest" (UK) or "Quarter rest" (US), as in
// Class Mode.
export function symbolText(s: string, names: NoteNames): string {
  return s.replace(/\{([A-Za-z]+)\}( rest)?/g, (m, k: string, r?: string) => {
    const l = k.toLowerCase();
    const w = names === "uk" ? (NN.uk[l] ? NN.uk[l] + (r || "") : "") : r ? (NRS[l] ? NRS[l] + r : "") : NN.us[l] ?? "";
    if (!w) return m;
    return k[0] === k[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;
  });
}

// The symbol as an SVG string (our own markup, never user text).
export function symbolSvg(id: string): string {
  return isSymbolId(id) ? (symArt as (id: string) => string)(id) : "";
}
