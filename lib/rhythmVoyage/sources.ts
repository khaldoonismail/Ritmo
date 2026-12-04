// Rhythm Voyage: where every rhythm comes from. Each source keeps its
// pattern exactly as published (a transcription of the notation image, the
// FAQ's grid, Wikipedia's text or score), and `parse` turns it into our
// steps (lib/rhythmVoyage/rhythms.ts). The check (npm run
// check:rhythm-voyage) parses every source and compares it with the game's
// pattern, so the game can't drift from its sources. The Credits page
// (app/credits/page.tsx) lists them all.
//
// Read on 4 December 2026.

export interface RhythmSource {
  id: string;
  title: string; // the page or work
  author: string;
  publisher: string;
  url: string;
  // The published works the page itself cites for this pattern.
  cites?: string;
  // The pattern as published, verbatim (or a faithful transcription of a
  // notation image, described in `how`).
  published: string;
  how: string;
  format: "strokes" | "grid2" | "grid1" | "xdots" | "bols" | "lily" | "onedrop" | "surdo" | "kuchi" | "durations" | "tresillo";
  // For formats that need it: the counting under the syllables (kuchi), the
  // upper voice (one drop).
  extra?: string;
}

const MW = { author: "Johnny Farraj", publisher: "MaqamWorld (maqamworld.com)" };
const MW_HOW = "Transcribed from the page's notation image (one stroke per eighth note; s = rest), as printed under the staff.";
const JAS = {
  title: "Middle Eastern Rhythms FAQ (“Jas's drum page”)",
  author: "Jas (khafif.com)",
  publisher: "khafif.com, mirrored at khafif.pages.dev/rhy",
  url: "https://khafif.pages.dev/rhy",
  cites: "Cited by Wikipedia's article “Dumbek rhythms”.",
};
const WP = "Wikipedia";

export const SOURCES: RhythmSource[] = [
  {
    id: "mw-maqsum",
    title: "Iqa' Maqsum 4/4",
    ...MW,
    url: "https://www.maqamworld.com/en/iqaa/maqsum.php",
    published: "D T s T D s T s",
    how: MW_HOW,
    format: "strokes",
  },
  {
    id: "mw-baladi",
    title: "Iqa' Baladi 4/4 (also called Masmudi Saghir)",
    ...MW,
    url: "https://www.maqamworld.com/en/iqaa/baladi.php",
    published: "D D s T D s T s",
    how: MW_HOW,
    format: "strokes",
  },
  {
    id: "mw-saidi",
    title: "Iqa' Saidi 4/4",
    ...MW,
    url: "https://www.maqamworld.com/en/iqaa/saidi.php",
    published: "D T s D D s T s",
    how: MW_HOW,
    format: "strokes",
  },
  {
    id: "mw-malfuf",
    title: "Iqa' Malfuf 2/4",
    ...MW,
    url: "https://www.maqamworld.com/en/iqaa/malfuf.php",
    published: "D:3 T:3 T:2",
    how: "Transcribed from the page's notation image: D and T are dotted eighths, the last T an eighth (lengths here in sixteenths).",
    format: "strokes",
  },
  {
    id: "mw-ayyub",
    title: "Iqa' Ayyub 2/4",
    ...MW,
    url: "https://www.maqamworld.com/en/iqaa/ayyub.php",
    published: "D s D T",
    how: MW_HOW,
    format: "strokes",
  },
  {
    id: "mw-samai",
    title: "Iqa' Sama'i Thaqil 10/8",
    ...MW,
    url: "https://www.maqamworld.com/en/iqaa/samai_thaqil.php",
    published: "D s s T s D D T s s",
    how: MW_HOW + " The dashed bar lines group it 3 + 2 + 2 + 3.",
    format: "strokes",
  },
  {
    id: "jas-khaliji",
    ...JAS,
    published: "sa`udI 2/4=3+3+2 | D--D--T-",
    how: "The FAQ's grid, one character per sixteenth (“-” = silence). The FAQ: in the Gulf this rhythm is called “sa`udI” (Saudi) or “khaliijii” and is played more slowly.",
    format: "grid1",
  },
  {
    id: "jas-karsilama",
    ...JAS,
    published: "karsilama 9/8=2+2+2+3 | D-__T-__D-__T-T-t-",
    how: "The FAQ's first (basic) karsilama grid, two characters per eighth (“_” and “-” = silence; lower-case t = a softer tak).",
    format: "grid2",
  },
  {
    id: "wp-clave",
    title: "Clave (rhythm)",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Clave_(rhythm)",
    cites: "Peñalosa, David (2009). The Clave Matrix; Afro-Cuban Rhythm: Its Principles and African Origins. Bembe Inc.",
    published: "X . . X . . X . . . X . X . . .",
    how: "The article's son clave (3-2) grid: one sixteenth per sign, X = a stroke. “Son clave has strokes on 1, 1a, 2&, 3&, 4.”",
    format: "xdots",
  },
  {
    id: "wp-bell",
    title: "Bell pattern (Standard pattern)",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Bell_pattern",
    cites: "Jones, A. M. (1959). Studies in African Music. Oxford University Press; Peñalosa (2009).",
    published: "X . X . X X . X . X . X",
    how: "The article's 12-pulse (12/8) standard pattern: one eighth per sign, X = a bell stroke.",
    format: "xdots",
  },
  {
    id: "wp-teental",
    title: "Teentaal",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Teental",
    cites: "Van Doel, Sarah M. (2008). Sikh Music: History, Text, and Praxis, p. 57.",
    published: "dha dhin dhin dha dha dhin dhin dha dha tin tin ta ta dhin dhin dha",
    how: "The article's theka, one bol per beat (matra). Bols with the low drum (dha, dhin) are our Dum lane, the open ones (tin, ta) our Tak lane.",
    format: "bols",
  },
  {
    id: "wp-rock",
    title: "Drum beat (“Straight blues/Rock groove”)",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Drum_beat",
    cites: "Berry, Mick and Gianni, Jason (2003). The Drummer's Bible, p. 36.",
    published: "bd4 sne bd sne",
    how: "The drums of the article's score (LilyPond): bass drum (bd) on 1 and 3, snare (sne) on 2 and 4. The cymbal's eighths are the backing.",
    format: "lily",
  },
  {
    id: "wp-onedrop",
    title: "One drop rhythm",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/One_drop_rhythm",
    cites: "Strong, Jeff (2011). Drums For Dummies, p. 163; Veal, Michael (2007). Dub, p. 32.",
    published: "r4 <bd ss> r4 <bd ss>",
    extra: "cymra8 cymra cymra cymra cymra cymra cymra cymra",
    how: "The article's score (LilyPond): bass drum and side stick together (bd ss) are our boom; the cymbal's eighths (cymra) between them are our chick.",
    format: "onedrop",
  },
  {
    id: "wp-samba",
    title: "Surdo",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Surdo",
    published: "primeira: sounds on the second beat | segunda: sounds on the first beat",
    how: "The article: the deepest surdo (primeira) “sounds on the second beat of the samba's basic ‘one, two’ rhythm”; the higher segunda “sounds on the first beat”. Two bars of 2/4.",
    format: "surdo",
  },
  {
    id: "wp-taiko",
    title: "Kuchi shōga",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Kuchi_sh%C5%8Dga",
    cites: "Bender, Shawn Morgan (2012). Taiko Boom. University of California Press.",
    published: "Don (tsu) doko don, don (tsu) don kon, doko don (tsu) don",
    extra: "1 . 3&4, 1 . 3 4, 1&2 . 4",
    how: "The article's example in common time, three bars, with its counting. (tsu) is a light, silent-counted beat and is left out, as in the counting.",
    format: "kuchi",
  },
  {
    id: "wp-tango",
    title: "Tango music (“Typical tango rhythm”)",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Tango_music",
    cites: "Blatter, Alfred (2007). Revisiting Music Theory: A Guide to the Practice, p. 28. Routledge.",
    published: "4/4: dotted quarter, dotted quarter, quarter",
    how: "Transcribed from the article's figure “Typical tango rhythm” (in eighths: 3 + 3 + 2).",
    format: "durations",
  },
  {
    id: "wp-habanera",
    title: "Tresillo (rhythm)",
    author: WP,
    publisher: "en.wikipedia.org",
    url: "https://en.wikipedia.org/wiki/Tresillo_(rhythm)",
    cites: "Peñalosa, David (2010). The Clave Matrix, p. 43; Roberts, John Storm (1979). The Latin Tinge, p. 6.",
    published: "tresillo 3+3+2 | with the second main beat",
    how: "The article: “The common figure known as the habanera consists of tresillo with the second main beat.” Tresillo groups 8 pulses (sixteenths of a 2/4 bar) 3 + 3 + 2.",
    format: "tresillo",
  },
];

export const sourceById = (id: string) => SOURCES.find((s) => s.id === id) ?? null;

// ---- parsers: published pattern → our steps -----------------------------------------------

const STROKE: Record<string, string> = { D: "D", T: "T", t: "t", s: "-", X: "X", ".": "-", "-": "-", _: "-" };

function rep(c: string, n: number) {
  return c + "-".repeat(n - 1);
}

// "D T s T" or "D:3 T:3 T:2" (a length in steps after the colon).
function strokes(p: string): string {
  return p
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [s, n] = tok.split(":");
      const c = STROKE[s];
      if (c === undefined) throw new Error(`unknown stroke ${s}`);
      return c === "-" ? "-".repeat(Number(n ?? 1)) : rep(c, Number(n ?? 1));
    })
    .join("");
}

// A grid after "|": `per` characters per step, the first one counts.
function grid(p: string, per: number): string {
  const g = p.split("|")[1].trim();
  let out = "";
  for (let i = 0; i < g.length; i += per) {
    const c = STROKE[g[i]];
    if (c === undefined) throw new Error(`unknown grid sign ${g[i]}`);
    out += c;
  }
  return out;
}

// A tiny LilyPond reader: notes / <chords> / r, each with an optional
// length (4 = quarter, 8 = eighth) that carries on. One step = an eighth.
function lily(p: string): string[][] {
  const out: string[][] = [];
  let len = 4;
  const toks = p.match(/<[^>]*>\d*|\S+/g) ?? [];
  for (const t of toks) {
    const m = /^(<[^>]*>|[a-z]+)(\d*)$/.exec(t);
    if (!m) throw new Error(`bad LilyPond ${t}`);
    if (m[2]) len = Number(m[2]);
    const notes = m[1].startsWith("<") ? m[1].slice(1, -1).trim().split(/\s+/) : m[1] === "r" ? [] : [m[1]];
    const steps = 8 / len;
    out.push(notes);
    for (let k = 1; k < steps; k++) out.push([]);
  }
  return out;
}

const DUMS = new Set(["dha", "dhin"]);
const TAKS = new Set(["tin", "ta", "na", "tun"]);

// "1 . 3&4": the bar's counts; digits are beats, "&" the eighth after.
function counts(bar: string): string {
  const steps = Array(8).fill("-");
  let beat = 0;
  for (const ch of bar.replace(/\s+/g, "")) {
    if (/\d/.test(ch)) {
      beat = Number(ch);
      steps[(beat - 1) * 2] = "X";
    } else if (ch === "&") steps[(beat - 1) * 2 + 1] = "X";
    else if (ch === ".") beat += 1;
  }
  return steps.join("");
}

export function parseSource(s: RhythmSource): string {
  switch (s.format) {
    case "strokes":
      return strokes(s.published);
    case "grid1":
      return grid(s.published, 1);
    case "grid2":
      return grid(s.published, 2);
    case "xdots":
      return s.published
        .trim()
        .split(/\s+/)
        .map((c) => STROKE[c])
        .join("");
    case "bols":
      return s.published
        .trim()
        .split(/\s+/)
        .map((b) => (DUMS.has(b) ? "D" : TAKS.has(b) ? "T" : "?"))
        .join("");
    case "lily":
      return lily(s.published)
        .map((n) => (n.includes("bd") ? "D" : n.includes("sne") ? "T" : "-"))
        .join("");
    case "onedrop": {
      const low = lily(s.published);
      const top = lily(s.extra ?? "");
      return low.map((n, i) => (n.includes("bd") ? "D" : top[i]?.includes("cymra") ? "T" : "-")).join("");
    }
    case "surdo": {
      // one bar of 2/4 in eighths: beat 1 = step 0, beat 2 = step 2; two bars
      const bar = ["-", "-", "-", "-"];
      const prim = /primeira: sounds on the (first|second) beat/.exec(s.published)?.[1];
      const seg = /segunda: sounds on the (first|second) beat/.exec(s.published)?.[1];
      if (!prim || !seg) throw new Error("surdo text not found");
      bar[prim === "first" ? 0 : 2] = "D";
      bar[seg === "first" ? 0 : 2] = "T";
      return bar.join("").repeat(2);
    }
    case "kuchi":
      return (s.extra ?? "").split(",").map(counts).join("");
    case "durations": {
      const len: Record<string, number> = { "dotted quarter": 3, quarter: 2, eighth: 1, half: 4 };
      return s.published
        .split(":")[1]
        .split(",")
        .map((d) => rep("X", len[d.trim()]))
        .join("");
    }
    case "tresillo": {
      const steps = Array(8).fill("-");
      let at = 0;
      for (const g of [3, 3, 2]) {
        steps[at] = "X";
        at += g;
      }
      if (/with the second main beat/.test(s.published)) steps[4] = "X";
      return steps.join("");
    }
  }
}

// Taiko's syllables from the source: the words, "doko" = do + ko, (tsu) left out.
export function kuchiWords(s: RhythmSource): string[] {
  return s.published
    .replace(/\(tsu\)/g, "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .flatMap((w) => (/^doko$/i.test(w) ? [w[0] === "D" ? "Do" : "do", "ko"] : [w]));
}

export function bolWords(s: RhythmSource): string[] {
  return s.published.trim().split(/\s+/);
}
