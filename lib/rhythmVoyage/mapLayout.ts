import { STOPS, type StopId } from "./rhythms";

// Where everything sits on Rhythm Voyage's world map, for one screen size:
// each stop's stage and label, and where the balloon parks beside each stop.
//
// Places are real (longitude / latitude); the stages hang off them on a
// short line. On a small screen the stops of one region (the Arab world
// and India; the Caribbean) are close together, so each stage is placed
// where it overlaps no other stage, label, place dot, the compass or the
// balloon's parking spots, starting from its preferred side (Stop.dx/dy).
// The balloon parks beside its stop's stage, never on a stage or label.
// scripts/check-rhythm-voyage-map.ts checks this at every screen size.

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export const overlaps = (a: Box, b: Box, gap = 0) =>
  a.x0 < b.x1 + gap &&
  b.x0 < a.x1 + gap &&
  a.y0 < b.y1 + gap &&
  b.y0 < a.y1 + gap;
const shift = (b: Box, x: number, y: number): Box => ({
  x0: b.x0 + x,
  y0: b.y0 + y,
  x1: b.x1 + x,
  y1: b.y1 + y,
});
const inside = (b: Box, area: Box) =>
  b.x0 >= area.x0 && b.y0 >= area.y0 && b.x1 <= area.x1 && b.y1 <= area.y1;
const boxDist = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

type Seg = [number, number, number, number];
// Do two segments cross (not just touch at an end)?
function crosses(a: Seg, b: Seg): boolean {
  const d = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const p1 = [a[0], a[1]], p2 = [a[2], a[3]], p3 = [b[0], b[1]], p4 = [b[2], b[3]];
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
// Does a segment pass through a box (sampled finely)?
export function segHitsBox(l: Seg, b: Box): boolean {
  for (let i = 0; i <= 40; i++) {
    const x = l[0] + ((l[2] - l[0]) * i) / 40;
    const y = l[1] + ((l[3] - l[1]) * i) / 40;
    if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
  }
  return false;
}

// Two stops whose stages are close: is one's stage on the wrong side of
// the other's (north of it while its place is south, or the other way;
// the same east / west when the stages are side by side)?
export function outOfOrder(pa: [number, number], a: [number, number], pb: [number, number], b: [number, number], ms: number): boolean {
  const near = Math.abs(a[0] - b[0]) < ms * 3 && Math.abs(a[1] - b[1]) < ms * 3;
  if (!near) return false;
  const sideBySide = Math.abs(a[1] - b[1]) < ms * 1.2;
  const stacked = Math.abs(a[0] - b[0]) < ms * 2.4;
  if (stacked && Math.abs(pa[1] - pb[1]) > ms * 0.4 && Math.sign(pa[1] - pb[1]) !== Math.sign(a[1] - b[1])) return true;
  if (sideBySide && Math.abs(pa[0] - pb[0]) > ms * 0.4 && Math.sign(pa[0] - pb[0]) !== Math.sign(a[0] - b[0])) return true;
  return false;
}

export interface MapStop {
  id: StopId;
  place: [number, number]; // the red dot
  at: [number, number]; // the stage's centre
  stage: Box; // the little stage (with its lock / stamps badge)
  label: Box; // the name under it
  balloon: [number, number]; // the balloon's centre when it is parked here
  balloonBox: Box;
}

export interface MapLayout {
  w: number;
  h: number;
  tb: number; // top bar
  strip: number; // the stop card at the bottom
  area: Box; // the map between them
  ms: number; // stage size
  bs: number; // balloon size (its box is bs × 1.5 bs)
  compass: Box | null;
  compassAt: [number, number];
  lon0: number;
  lon1: number;
  lat0: number;
  lat1: number;
  stops: Record<StopId, MapStop>;
}

// The stage drawing (art.tsx StopStage), in stage sizes, around its centre.
export const STAGE_BOX: Box = { x0: -0.63, y0: -0.73, x1: 0.77, y1: 0.43 };
// The name under it: a pill as wide as the name (a rough upper bound of
// the bold font's width; the browser check measures the real text), with
// a bigger font on phones so it can be read.
export function labelSize(place: string, ms: number, phone: boolean, proj = false): { fs: number; halfW: number; halfH: number; y: number } {
  // never smaller than 9 px on a phone, 11 on a tablet, 14 on a projector
  const fs = Math.max(ms * (phone ? 0.27 : proj ? 0.25 : 0.2), phone ? 9 : proj ? 14 : 11);
  return { fs, halfW: Math.max(ms * 0.7, (place.length * 0.62 * fs) / 2 + ms * 0.14), halfH: Math.max(ms * 0.19, fs * 0.78), y: ms * 0.68 };
}
const scale = (b: Box, s: number): Box => ({
  x0: b.x0 * s,
  y0: b.y0 * s,
  x1: b.x1 * s,
  y1: b.y1 * s,
});

const cache = new Map<string, MapLayout>();

export function mapLayout(
  w: number,
  h: number,
  phone: boolean,
  proj: boolean,
): MapLayout {
  const key = `${Math.round(w)}x${Math.round(h)}${phone ? "p" : ""}${proj ? "P" : ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const tb = phone ? 52 : proj ? 100 : 70;
  const strip = phone ? 70 : proj ? 170 : 124;
  const mapH = h - tb - strip;
  const area: Box = { x0: 4, y0: tb + 4, x1: w - 4, y1: tb + mapH - 4 };
  const lon0 = -128;
  const lon1 = 160;
  const lat0 = phone ? 62 : 70;
  const lat1 = phone ? -46 : -50;
  const X = (lon: number) => ((lon - lon0) / (lon1 - lon0)) * w;
  const Y = (lat: number) => tb + ((lat0 - lat) / (lat0 - lat1)) * mapH;
  const cr = proj ? 46 : 30;
  const compassAt: [number, number] = [
    proj ? 80 : 54,
    tb + mapH - (proj ? 80 : 54),
  ];
  const compass: Box | null = phone
    ? null
    : {
        x0: compassAt[0] - cr,
        y0: compassAt[1] - cr - (proj ? 30 : 20),
        x1: compassAt[0] + cr,
        y1: compassAt[1] + cr,
      };
  const places = Object.fromEntries(
    STOPS.map((s) => [s.id, [X(s.lon), Y(s.lat)] as [number, number]]),
  ) as Record<StopId, [number, number]>;
  // Stage and balloon sizes: as before, but smaller when the map is small
  // (a narrow portrait tablet; a projector at 1280 × 720).
  const fit = Math.sqrt(
    (w * mapH) / (phone ? 175000 : proj ? 1150000 : 560000),
  );
  let ms = Math.round(
    Math.min(
      phone ? 46 : proj ? 96 : 66,
      (phone ? 46 : proj ? 96 : 66) * fit,
      w / (phone ? 15 : 14.5),
    ),
  );
  // If some stage finds no free place, everything a little smaller and again.
  for (let tries = 0; ; tries++) {
    const r = place(ms);
    if (r.ok || tries >= 20 || ms <= 24) {
      const layout: MapLayout = {
        w,
        h,
        tb,
        strip,
        area,
        ms,
        bs: r.bs,
        compass,
        compassAt,
        lon0,
        lon1,
        lat0,
        lat1,
        stops: r.stops,
      };
      cache.set(key, layout);
      return layout;
    }
    ms = Math.round(ms * 0.96);
  }

  function place(ms: number): {
    ok: boolean;
    bs: number;
    stops: Record<StopId, MapStop>;
  } {
    const bs = Math.round(ms * (phone ? 1.1 : 1.3));
    const dot = (p: [number, number]): Box => ({
      x0: p[0] - 6,
      y0: p[1] - 6,
      x1: p[0] + 6,
      y1: p[1] + 6,
    });
    const stageAt = (x: number, y: number) => shift(scale(STAGE_BOX, ms), x, y);
    let labelOf = { fs: 0, halfW: 0, halfH: 0, y: 0 };
    const labelAt = (x: number, y: number): Box => ({ x0: x - labelOf.halfW - ms * 0.02, y0: y + labelOf.y - labelOf.halfH - ms * 0.02, x1: x + labelOf.halfW + ms * 0.02, y1: y + labelOf.y + labelOf.halfH + ms * 0.02 });
    const footAt = (x: number, y: number) =>
      union(stageAt(x, y), labelAt(x, y));
    const bBox = (x: number, y: number): Box => ({
      x0: x - bs / 2,
      y0: y - bs * 0.75,
      x1: x + bs / 2,
      y1: y + bs * 0.75,
    });
    const gap = ms * 0.06;

    // Crowded stops first (most neighbours close by), so they get the room.
    const near = (a: StopId) =>
      STOPS.filter(
        (b) =>
          b.id !== a &&
          Math.hypot(
            places[a][0] - places[b.id][0],
            places[a][1] - places[b.id][1],
          ) <
            ms * 4,
      ).length;
    const order = [...STOPS].sort(
      (a, b) => near(b.id) - near(a.id) || STOPS.indexOf(a) - STOPS.indexOf(b),
    );

    const feet: Box[] = []; // placed stages + labels
    const lines: Seg[] = []; // placed lines from a place to its stage
    const placed: { place: [number, number]; at: [number, number] }[] = [];
    const slots: Box[] = []; // placed balloon spots (kept clear of other stages)
    const out = {} as Record<StopId, MapStop>;
    let ok = true;
    const angles = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12);

    // Where the balloon can park beside a stage at (x, y): left or right of
    // it first, then above, then a little further out.
    const balloonSpots = (x: number, y: number): [number, number][] => {
      const side = Math.max(ms * 0.77, labelOf.halfW) + bs / 2 + gap;
      const top = y - ms * 0.73 - bs * 0.75 - gap;
      const bottom = y + labelOf.y + labelOf.halfH + bs * 0.75 + gap;
      const res: [number, number][] = [];
      for (const e of [0, ms * 0.25, ms * 0.5]) {
        for (const dy of [-0.15, -0.5, 0.15]) res.push([x - side - e, y + dy * ms], [x + side + e, y + dy * ms]);
        for (const dx of [0, -0.45, 0.45]) res.push([x + dx * ms, top - e]);
        res.push([x, bottom + e]);
      }
      return res;
    };
    // The best balloon spot beside a stage: free (on the map, clear of
    // every stage, label and the compass) and clearly nearer its own stop
    // than any other, the clearest first; null if there is none.
    const parts: { id: StopId; box: Box }[] = []; // placed stages and labels, apart
    const pickBalloon = (id: StopId, x: number, y: number, ownParts: Box[]): [number, number] | null => {
      let pick: [number, number] | null = null;
      let margin = -Infinity;
      const spots = balloonSpots(x, y);
      for (const [i, c] of spots.entries()) {
        const b = bBox(c[0], c[1]);
        if (!inside(b, area) || (compass && overlaps(b, compass, gap))) continue;
        if (ownParts.some((o) => overlaps(b, o, gap))) continue;
        const others = parts.filter((p) => p.id !== id);
        if (others.some((o) => overlaps(b, o.box, gap))) continue;
        const own = Math.min(...ownParts.map((o) => boxDist(b, o)));
        const other = Math.min(Infinity, ...others.map((o) => boxDist(b, o.box)));
        if (own > ms * 0.8 || other < own + ms * 0.3) continue;
        // the first spot that fits, in the order of balloonSpots (its
        // side at the stage's height first); much closer counts more
        const m = -own - i * ms * 0.02;
        if (m > margin) {
          margin = m;
          pick = c;
        }
      }
      return pick;
    };

    for (const s of order) {
      labelOf = labelSize(s.place, ms, phone, proj);
      const [px, py] = places[s.id];
      let best: {
        x: number;
        y: number;
        cost: number;
        slot: [number, number];
      } | null = null;
      for (let r = 0.85; r <= 6 && !best; r += 0.15) {
        for (const a of angles) {
          const ox = r * Math.cos(a);
          const oy = r * Math.sin(a);
          const x = px + ox * ms;
          const y = py + oy * ms;
          const foot = footAt(x, y);
          if (!inside(foot, area)) continue;
          if (feet.some((f) => overlaps(foot, f, gap))) continue;
          if (slots.some((f) => overlaps(foot, f, gap))) continue;
          if (compass && overlaps(foot, compass, gap)) continue;
          if (STOPS.some((o) => overlaps(foot, dot(places[o.id])))) continue;
          // its line crosses no other line and runs under no other stage
          const line: Seg = [px, py, x, y];
          if (lines.some((l) => crosses(l, line))) continue;
          if (feet.some((f) => segHitsBox(line, f))) continue;
          if (lines.some((l) => segHitsBox(l, foot))) continue;
          // near each other, stages keep their places' order (north / south, west / east)
          if (placed.some((o) => outOfOrder(places[s.id], [x, y], o.place, o.at, ms))) continue;
          // a free spot for the balloon beside it
          const slot = pickBalloon(s.id, x, y, [stageAt(x, y), labelAt(x, y)]);
          if (!slot) continue;
          const cost = Math.hypot(ox - s.dx, oy - s.dy) * 0.6 + r;
          if (!best || cost < best.cost) best = { x, y, cost, slot };
        }
      }
      if (!best) {
        ok = false;
        // nowhere free: its preferred spot (and the caller tries smaller)
        const x = px + s.dx * ms;
        const y = py + s.dy * ms;
        best = { x, y, cost: 0, slot: [x - ms * 1.25, y - ms * 1.15] };
      }
      const foot = footAt(best.x, best.y);
      feet.push(foot);
      parts.push({ id: s.id, box: stageAt(best.x, best.y) }, { id: s.id, box: labelAt(best.x, best.y) });
      lines.push([places[s.id][0], places[s.id][1], best.x, best.y]);
      placed.push({ place: places[s.id], at: [best.x, best.y] });
      slots.push(bBox(best.slot[0], best.slot[1]));
      out[s.id] = {
        id: s.id,
        place: [px, py],
        at: [best.x, best.y],
        stage: stageAt(best.x, best.y),
        label: labelAt(best.x, best.y),
        balloon: best.slot,
        balloonBox: bBox(best.slot[0], best.slot[1]),
      };
    }
    // A later stage may have been placed next to an earlier balloon spot's
    // stop: choose each balloon spot again against all stages.
    for (const s of STOPS) {
      labelOf = labelSize(s.place, ms, phone, proj);
      const m = out[s.id];
      const slot = pickBalloon(s.id, m.at[0], m.at[1], [m.stage, m.label]);
      if (slot) {
        m.balloon = slot;
        m.balloonBox = bBox(slot[0], slot[1]);
      } else ok = false;
    }
    return { ok, bs, stops: out };
  }
}
