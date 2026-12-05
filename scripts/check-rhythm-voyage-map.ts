// Automated check of Rhythm Voyage's world map (lib/rhythmVoyage/mapLayout.ts):
//
//   npm run check:rhythm-voyage-map
//
// At every screen size of a grid covering phones in landscape, tablets in
// landscape and portrait, and projectors (class mode), and for every stop:
//   * no stage, label or the balloon overlaps another, and all stay on the
//     map (between the top bar and the stop card, clear of the compass);
//   * the balloon parks beside the selected stop (closer to it than to any
//     other stop), never on a stage or a label;
//   * stages near each other keep their places' order (north / south,
//     west / east), no line from a place to its stage crosses another or
//     runs under another stage, and no stage covers a place's red dot;
//   * the names are big enough to read (9 px on phones, 11 on tablets,
//     14 on projectors) and every stage at least 26 px on a phone, 28 elsewhere;
// and in the code: the balloon flies to the selected stop's spot (about a
// second) and the map opens on the last stop visited, else Egypt.
// Exits with code 1 and lists failures if anything is wrong.

import { readFileSync } from "node:fs";
import path from "node:path";
import { STOPS, type StopId } from "../lib/rhythmVoyage/rhythms";
import { labelSize, mapLayout, outOfOrder, overlaps, segHitsBox, type Box, type MapLayout } from "../lib/rhythmVoyage/mapLayout";

const ROOT = path.resolve(__dirname, "..");
let failures = 0;
let checks = 0;
const check = (name: string, ok: boolean, detail = "") => {
  checks++;
  if (!ok) {
    failures++;
    if (failures <= 40) console.error(`✗ ${name}${detail ? ` (${detail})` : ""}`);
  }
};

type Kind = "phone landscape" | "tablet landscape" | "tablet portrait" | "projector";
const sizes: [Kind, number, number][] = [];
// phones in landscape: 360 to 500 px tall (every current phone; the old 4-inch 320 is not covered)
for (let w = 640; w <= 960; w += 16) for (let h = 350; h <= 500; h += 15) if (w > h * 1.3) sizes.push(["phone landscape", w, h]);
for (let w = 900; w <= 1600; w += 25) for (let h = 600; h <= 1100; h += 25) if (w > h && h > 500 && w < 1600) sizes.push(["tablet landscape", w, h]);
for (let w = 600; w <= 1100; w += 25) for (let h = 900; h <= 1400; h += 25) if (h > w) sizes.push(["tablet portrait", w, h]);
// projectors and big screens: 4:3 to 21:9
for (let w = 1024; w <= 2560; w += 64) for (let h = 576; h <= 1440; h += 48) if (w > h && w / h <= 2.4) sizes.push(["projector", w, h]);
const MIN_FONT: Record<Kind, number> = { "phone landscape": 9, "tablet landscape": 11, "tablet portrait": 11, projector: 14 };

const center = (b: Box): [number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
const inside = (b: Box, a: Box) => b.x0 >= a.x0 - 0.01 && b.y0 >= a.y0 - 0.01 && b.x1 <= a.x1 + 0.01 && b.y1 <= a.y1 + 0.01;
const boxDist = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));

let worst = { kind: "", w: 0, h: 0, font: 99 };
const perKind = new Map<Kind, number>();
for (const [kind, w, h] of sizes) {
  const phone = kind === "phone landscape";
  const proj = kind === "projector";
  const L: MapLayout = mapLayout(w, h, phone, proj);
  const at = `${kind} ${w}×${h}`;
  perKind.set(kind, (perKind.get(kind) ?? 0) + 1);
  const ids = STOPS.map((s) => s.id);
  const things: { name: string; stop: StopId; box: Box }[] = [];
  for (const id of ids) {
    const m = L.stops[id];
    things.push({ name: `${id} stage`, stop: id, box: m.stage }, { name: `${id} label`, stop: id, box: m.label });
    check(`${at}: ${id} on the map`, inside(m.stage, L.area) && inside(m.label, L.area));
    if (L.compass) check(`${at}: ${id} clear of the compass`, !overlaps(m.stage, L.compass) && !overlaps(m.label, L.compass));
  }
  // stages and labels
  for (let i = 0; i < things.length; i++)
    for (let j = i + 1; j < things.length; j++) {
      if (things[i].stop === things[j].stop) continue;
      check(`${at}: ${things[i].name} and ${things[j].name} don't overlap`, !overlaps(things[i].box, things[j].box));
    }
  // the balloon, parked at each stop in turn
  for (const id of ids) {
    const m = L.stops[id];
    const b = m.balloonBox;
    check(`${at}: balloon at ${id} on the map`, inside(b, L.area));
    for (const t of things) check(`${at}: balloon at ${id} clear of ${t.name}`, !overlaps(b, t.box));
    if (L.compass) check(`${at}: balloon at ${id} clear of the compass`, !overlaps(b, L.compass));
    const own = Math.min(boxDist(b, m.stage), boxDist(b, m.label));
    const nearestOther = Math.min(...ids.filter((o) => o !== id).map((o) => Math.min(boxDist(b, L.stops[o].stage), boxDist(b, L.stops[o].label))));
    check(`${at}: balloon parks beside ${id}`, own <= L.ms * 1.2 && own < nearestOther, `${own.toFixed(0)} px from it, ${nearestOther.toFixed(0)} px from another`);
    const [cx, cy] = center(b);
    check(`${at}: balloon at ${id} centred on its spot`, Math.abs(cx - m.balloon[0]) < 0.01 && Math.abs(cy - m.balloon[1]) < 0.01);
    check(`${at}: balloon is ${L.bs} × ${1.5 * L.bs}`, Math.abs(b.x1 - b.x0 - L.bs) < 0.01 && Math.abs(b.y1 - b.y0 - 1.5 * L.bs) < 0.01);
  }
  // order, lines, dots
  for (const a of ids)
    for (const o of ids) {
      if (a === o) continue;
      const A = L.stops[a];
      const B = L.stops[o];
      check(`${at}: ${a} and ${o} in their places' order`, !outOfOrder(A.place, A.at, B.place, B.at, L.ms));
      check(`${at}: ${a}'s line clear of ${o}'s stage`, !segHitsBox([A.place[0], A.place[1], A.at[0], A.at[1]], { x0: B.stage.x0, y0: B.stage.y0, x1: B.stage.x1, y1: B.label.y1 }));
      check(`${at}: ${a}'s stage leaves ${o}'s dot visible`, !overlaps(A.stage, { x0: B.place[0] - 4, y0: B.place[1] - 4, x1: B.place[0] + 4, y1: B.place[1] + 4 }));
    }
  // readable names
  const font = labelSize("x", L.ms, phone, proj).fs;
  check(`${at}: stages at least ${phone ? 26 : 28} px`, L.ms >= (phone ? 26 : 28), `${L.ms}`);
  check(`${at}: names at least ${MIN_FONT[kind]} px`, font >= MIN_FONT[kind], `${font.toFixed(1)} px`);
  if (font < worst.font) worst = { kind, w, h, font };
}

// the same size gives the same map (no flicker)
check("the layout is the same each time", JSON.stringify(mapLayout(1180, 820, false, false)) === JSON.stringify(mapLayout(1180, 820, false, false)));

// ---- the code ---------------------------------------------------------------------------------
const game = readFileSync(path.join(ROOT, "components/rhythmVoyage/RhythmVoyageGame.tsx"), "utf8");
const art = readFileSync(path.join(ROOT, "components/rhythmVoyage/art.tsx"), "utf8");
check("the map uses the layout", /const L = mapLayout\(w, h, phone, proj\)/.test(game) && /const pos = \(id: StopId\) => L\.stops\[id\]\.at/.test(game));
check("the balloon goes to the selected stop's spot", /const \[bx, by\] = L\.stops\[stop\]\.balloon/.test(game) && /<Balloon x=\{bx\} y=\{by\} s=\{L\.bs\} kid=\{kid\} at=\{stop\} \/>/.test(game));
check("the balloon flies (about a second, eased, with a little rise)", /export const BALLOON_FLIGHT_MS = (9\d\d|1[01]\d\d);/.test(art) && /const dur = BALLOON_FLIGHT_MS/.test(art) && /Math\.sin\(Math\.PI \* e\) \* lift/.test(art));
check("the balloon jumps with reduced motion", /prefers-reduced-motion: reduce/.test(art));
check("the balloon flies only to a new stop (a resize or turn puts it straight there)", /const newStop = at !== was\.current;/.test(art) && /if \(d < 1 \|\| still \|\| !newStop\)/.test(art));
check("the map opens on the last stop visited, else Egypt", /loadLastStop\(\)\) \|\| "egypt"/.test(game) && /useEffect\(\(\) => saveLastStop\(stop\), \[stop\]\)/.test(game));
check("a stop's label is drawn at the layout's size", /label=\{labelSize\(s\.place, ms, phone, proj\)\}/.test(game));

if (failures) {
  console.error(`\n${checks} checks, ${failures} failed`);
  process.exit(1);
}
console.log(
  `✓ Rhythm Voyage map: ${sizes.length} screen sizes (${[...perKind].map(([k, n]) => `${n} ${k}`).join(", ")}) × ${STOPS.length} stops: no stage, label or balloon overlaps another; the balloon parks beside the selected stop; nearby stages keep their places' order; lines and dots clear; names ≥ ${worst.font.toFixed(1)} px (smallest: ${worst.kind} ${worst.w}×${worst.h}). ${checks} checks.`,
);
