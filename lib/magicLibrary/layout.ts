// Magic Library: fitting the Memory Pairs grid into the space it has.
// Pure (no DOM), so the check script can test every screen size.

export const MIN_CARD = 64; // px: the smallest a card may be on any side
export const GRID_GAP = { normal: 12, compact: 6 } as const;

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
