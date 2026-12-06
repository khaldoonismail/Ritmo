// Magic Library: fitting the Memory Pairs grid into the space it has.
// Pure (no DOM), so the check script can test every screen size.

export const MIN_CARD = 64; // px: the smallest a card may be on any side
export const GRID_GAP = { normal: 12, compact: 6 } as const;
// The owl's column beside the play area, and the room kept under the
// Memory Pairs grid for the explanation (on phones it floats over the cards).
export const SIDE_W = { class: 220, compact: 92, portrait: 150, normal: 190 } as const;
export const STRIP_H = { class: 240, normal: 168 } as const;
// When the explanation floats over the Memory grid instead of taking room
// under it: on phones, and on short projector screens (720p and below).
export const explainFloats = (compact: boolean, klass: boolean, areaH: number) => compact || (klass && areaH < 700);
// The top bar's height and the play area's padding (the check script uses
// these to work out the area at every screen size; measured in the browser).
export const TOP_BAR = { compact: 56, normal: 72, class: 112 } as const;
export const PAD = { compact: { x: 10, bottom: 8, gap: 8 }, normal: { x: 16, bottom: 16, gap: 16 }, class: { x: 25.6, bottom: 25.6, gap: 25.6 } } as const;

export interface CardFit {
  w: number;
  h: number;
  gap: number;
  // the grid's own size, centred in the area
  width: number;
  height: number;
}

// The biggest cards for `cols` × `rows` in an area W × H. Cards may be
// wider than tall (phones on their side) but not more than 1.9 : 1, and
// not taller than 1.25 : 1.
export function fitGrid(W: number, H: number, cols: number, rows: number, gap: number): CardFit {
  let w = (W - gap * (cols - 1)) / cols;
  let h = (H - gap * (rows - 1)) / rows;
  w = Math.min(w, h * 1.9);
  h = Math.min(h, w * 1.25);
  w = Math.floor(w);
  h = Math.floor(h);
  return { w, h, gap, width: w * cols + gap * (cols - 1), height: h * rows + gap * (rows - 1) };
}

// Landscape screens lay the grid out wide (more columns than rows);
// a tablet held upright turns it (more rows than columns).
export function gridShape(grid: { cols: number; rows: number }, portrait: boolean): { cols: number; rows: number } {
  const long = Math.max(grid.cols, grid.rows);
  const short = Math.min(grid.cols, grid.rows);
  return portrait ? { cols: short, rows: long } : { cols: long, rows: short };
}

// Quick Match and Speed Shelf: the question card and the 2-column answer
// cards in an area W × H (the explanation, when shown, sits below them).
export interface QuickFit {
  qW: number;
  qH: number;
  ansW: number;
  ansH: number;
  gap: number;
  rowGap: number; // between the question card and the answers
  header: number; // the "What does this symbol mean?" line (phones, class)
  explainH: number;
  col: boolean; // question above the answers (portrait)
  // the whole thing's height (header + cards + explanation, with gaps)
  height: number;
  width: number;
}
export const EXPLAIN_H = { class: 250, classShort: 160, compact: 104, normal: 176 } as const;
// A projector under about 720 px tall gets the slimmer class explanation.
export const shortClass = (klass: boolean, areaH: number) => klass && areaH < 600;

export function quickFit(W: number, H: number, o: { compact: boolean; klass: boolean; portrait: boolean; explain: boolean; symbolAnswers: boolean; choices: number }): QuickFit {
  const { compact, klass } = o;
  const col = o.portrait;
  const explainH = o.explain ? (klass ? (shortClass(klass, H) ? EXPLAIN_H.classShort : EXPLAIN_H.class) : compact ? EXPLAIN_H.compact : EXPLAIN_H.normal) : 0;
  const header = klass ? 56 : compact ? 30 : 0;
  const outerGap = compact ? 6 : 16;
  const availH = H - explainH - header - outerGap * ((header ? 1 : 0) + (explainH ? 1 : 0));
  const rowGap = compact ? 16 : 30;
  const gap = compact ? 8 : 14;
  const nCols = 2;
  const nRows = Math.ceil(o.choices / nCols);
  let qW = col ? Math.min(W * 0.6, availH * 0.36) : Math.min(availH / 0.78, W * 0.34);
  let qH = qW * (col ? 0.7 : 0.78);
  const ansAreaW = col ? W : W - qW - rowGap;
  const ansAreaH = col ? availH - qH - rowGap : availH;
  const ansW = Math.floor(Math.min(klass ? 420 : 300, (ansAreaW - gap) / nCols));
  const ansH = Math.floor(Math.min(klass ? 260 : o.symbolAnswers ? 170 : 120, (ansAreaH - gap * (nRows - 1)) / nRows));
  qW = Math.floor(qW);
  qH = Math.floor(qH);
  const answersH = nRows * ansH + gap * (nRows - 1);
  const answersW = nCols * ansW + gap;
  const cardsH = col ? qH + rowGap + answersH : Math.max(qH, answersH);
  const width = col ? Math.max(qW, answersW) : qW + rowGap + answersW;
  const height = header + cardsH + explainH + outerGap * ((header ? 1 : 0) + (explainH ? 1 : 0));
  return { qW, qH, ansW, ansH, gap, rowGap, header, explainH, col, height, width };
}

// The biggest font size (12…max px) at which `text` fits a box, by an
// estimate of Nunito 800 widths (about 0.56 em a letter). `fits` says
// whether it fits at all.
export function fitTextSize(text: string, boxW: number, boxH: number, max: number): { fs: number; fits: boolean } {
  const words = text.split(" ");
  for (let fs = max; fs >= 12; fs -= 0.5) {
    const perLine = boxW / (fs * 0.56);
    let lines = 1;
    let used = 0;
    for (const wd of words) {
      if (wd.length > perLine) {
        lines = 99;
        break;
      }
      const len = wd.length + (used > 0 ? 1 : 0);
      if (used + len > perLine && used > 0) {
        lines++;
        used = wd.length;
      } else used += len;
    }
    if (lines * fs * 1.18 <= boxH) return { fs, fits: true };
  }
  return { fs: 12, fits: false };
}
