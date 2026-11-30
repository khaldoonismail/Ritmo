import { forwardRef } from "react";
import { glyphPaths, GLYPH_UNITS_PER_SPACE } from "@/lib/noteGlyphs";
import {
  barLength,
  barsFor,
  colorOf,
  keySignature,
  notation,
  pitchName,
  rowsFor,
  stemUp,
  staffPosition,
  type NameStyle,
  type NoteEvent,
  type Song,
} from "@/lib/soundGarden/music";

// The melody in real notation, drawn as SVG from lib/soundGarden/music.ts
// notation(): clef, key signature, time signature, note heads in the
// Boomwhacker colours (outlined in ink), stems, beams, flags, dots, ledger
// lines, rests and bar lines. Used live under the garden and, as a sheet
// of 4-bar lines, for the PNG export.

const INK = "#2B2745";
const TOP = 13.5; // the highest staff position drawn (half-spaces above the bottom line)
const BOTTOM = -4.5;

export const QUARTER_REST = "M-3 -15 L5 -6 L-1 0 L5 7 C0 4 -5 6 -1 13 C-8 8 -6 1 1 2 L-6 -4 L0 -9 Z"; // in tenths of a space

export function staffHeight(space: number, names: boolean): number {
  return ((TOP - BOTTOM) * space) / 2 + (names ? space * 1.2 : 0);
}

export interface StaffLineProps {
  song: Song;
  fromBar: number;
  toBar: number; // exclusive
  width: number;
  space: number; // px per staff space
  names: NameStyle | null; // note names under the heads
  playAt?: number | null; // the eighth being played
  showTime: boolean;
  y?: number;
}

// One line (system) of the staff.
export function StaffLine({ song, fromBar, toBar, width, space: s, names, playAt = null, showTime, y: y0 = 0 }: StaffLineProps) {
  const { settings } = song;
  const rows = rowsFor(settings);
  const bar = barLength(settings.meter);
  const totalBars = barsFor(settings.level);
  const events = notation(song);
  const yOf = (pos: number) => y0 + ((TOP - pos) * s) / 2;
  const headW = (425 / GLYPH_UNITS_PER_SPACE) * s;
  const glyph = s / GLYPH_UNITS_PER_SPACE;
  const stemLen = 3.5 * s;
  const keySig = keySignature(settings.key, settings.clef);
  const [beats, beatType] = settings.meter.split("/");

  const clefX = s * 0.6;
  const keyX = clefX + s * 3;
  const timeX = keyX + keySig.length * s * 1.15 + s * 0.4;
  const startX = timeX + (showTime ? s * 2.3 : 0) + s * 0.4;
  const endX = width - 2;
  const nBars = toBar - fromBar;
  const barW = (endX - startX) / nBars;
  const xOf = (e: number) => {
    const b = Math.floor(e / bar);
    return startX + (b - fromBar) * barW + s * 1.5 + ((e - b * bar) / bar) * (barW - s * 2.6);
  };

  const pos = (ev: NoteEvent) => staffPosition(rows[ev.row], settings.clef);
  // The highlight sits on the note (or rest) sounding now.
  const hl = playAt === null ? null : (events.flat().find((e) => e.start <= playAt && playAt < e.start + e.dur)?.start ?? playAt);
  const shown = events.slice(fromBar, toBar);
  const notes = shown.flat().filter((e): e is NoteEvent => e.kind === "note");
  const partnerOf = (ev: NoteEvent) => (ev.beam ? notes.find((o) => o !== ev && o.beam && Math.floor(o.start / 2) === Math.floor(ev.start / 2)) ?? null : null);

  // Stem end for every note (beamed pairs share a straight beam).
  const stemOf = (ev: NoteEvent) => {
    const p = pos(ev);
    const partner = partnerOf(ev);
    const up = stemUp(partner ? [p, pos(partner)] : [p]);
    const x = xOf(ev.start) + (up ? headW / 2 - 0.6 : -headW / 2 + 0.6);
    if (!partner) {
      let endY = up ? yOf(p) - stemLen : yOf(p) + stemLen;
      // Notes far from the staff reach the middle line.
      endY = up ? Math.min(endY, yOf(4)) : Math.max(endY, yOf(4));
      return { up, x, endY };
    }
    const [a, b] = ev.beam === "begin" ? [ev, partner] : [partner, ev];
    const ya = yOf(pos(a));
    const yb = yOf(pos(b));
    const xa = xOf(a.start) + (up ? headW / 2 - 0.6 : -headW / 2 + 0.6);
    const xb = xOf(b.start) + (up ? headW / 2 - 0.6 : -headW / 2 + 0.6);
    const slope = Math.max(-s * 0.5, Math.min(s * 0.5, (yb - ya) * 0.5));
    let ea = up ? Math.min(ya, yb + 0) - stemLen : Math.max(ya, yb) + stemLen;
    // The beam clears both heads.
    if (up) ea = Math.min(ea, Math.min(ya, yb - slope) - stemLen);
    else ea = Math.max(ea, Math.max(ya, yb - slope) + stemLen);
    ea = up ? Math.min(ea, yOf(4)) : Math.max(ea, yOf(4));
    const endY = ea + ((x - xa) / (xb - xa)) * slope;
    return { up, x, endY, beam: ev.beam === "begin" ? { xa, xb, ea, slope } : null };
  };

  const ledgerFor = (p: number) => {
    const out: number[] = [];
    for (let l = -2; l >= p; l -= 2) out.push(l);
    for (let l = 10; l <= p; l += 2) out.push(l);
    return out;
  };

  return (
    <g>
      {hl !== null && hl >= fromBar * bar && hl < toBar * bar && (
        <rect x={xOf(hl) - headW * 1.1} y={yOf(11)} width={headW * 2.2} height={yOf(-3) - yOf(11)} rx={s * 0.6} fill="#FFF1A8" />
      )}
      <g fill={INK}>
        {[0, 2, 4, 6, 8].map((l) => (
          <rect key={l} x={2} y={yOf(l) - 0.6} width={endX - 2} height={1.2} />
        ))}
        {settings.clef === "treble" ? (
          <path d={glyphPaths.gClef} transform={`translate(${clefX} ${yOf(2)}) scale(${glyph})`} />
        ) : (
          <path d={glyphPaths.fClef} transform={`translate(${clefX} ${yOf(6)}) scale(${glyph})`} />
        )}
        {keySig.map((k, i) => (
          <path key={i} d={k.alter === 1 ? glyphPaths.accidentalSharp : glyphPaths.accidentalFlat} transform={`translate(${keyX + i * s * 1.15} ${yOf(k.position)}) scale(${glyph})`} />
        ))}
        {showTime &&
          [
            [beats, 6],
            [beatType, 2],
          ].map(([d, p]) => (
            <text key={p} x={timeX + s * 0.95} y={yOf(Number(p))} fontSize={s * 2.15} fontWeight={900} textAnchor="middle" dominantBaseline="central" fontFamily="Georgia, 'Times New Roman', serif">
              {d}
            </text>
          ))}
        {/* bar lines and bar numbers */}
        {Array.from({ length: nBars }, (_, i) => {
          const b = fromBar + i;
          const x = startX + (i + 1) * barW;
          const final = b === totalBars - 1;
          return (
            <g key={b}>
              {final ? (
                <>
                  <rect x={x - s * 0.75} y={yOf(8)} width={1.2} height={4 * s} />
                  <rect x={x - s * 0.45} y={yOf(8)} width={s * 0.45} height={4 * s} />
                </>
              ) : (
                <rect x={x - 0.7} y={yOf(8)} width={1.4} height={4 * s} />
              )}
              <text x={startX + i * barW + 2} y={yOf(8) - s * 0.9} fontSize={s * 1.05} fontWeight={800} fill={INK} opacity={0.55}>
                {b + 1}
              </text>
            </g>
          );
        })}
        {/* rests */}
        {shown.flat().map((ev, i) => {
          if (ev.kind !== "rest") return null;
          if (ev.wholeBar) {
            const b = Math.floor(ev.start / bar);
            const cx = startX + (b - fromBar + 0.5) * barW;
            return <rect key={`r${i}`} x={cx - s * 0.6} y={yOf(6)} width={s * 1.2} height={s * 0.5} />;
          }
          const x = xOf(ev.start);
          if (ev.dur === 4) return <rect key={`r${i}`} x={x - s * 0.6} y={yOf(4) - s * 0.5} width={s * 1.2} height={s * 0.5} />;
          if (ev.dur === 2) return <path key={`r${i}`} d={QUARTER_REST} transform={`translate(${x} ${yOf(4)}) scale(${s / 10})`} />;
          return (
            <g key={`r${i}`} transform={`translate(${x} ${yOf(4)})`}>
              <circle cx={-s * 0.3} cy={-s * 0.55} r={s * 0.28} />
              <path d={`M${-s * 0.3} ${-s * 0.35} Q${s * 0.2} ${-s * 0.3} ${s * 0.45} ${-s * 0.8} L${-s * 0.15} ${s * 1.1}`} fill="none" stroke={INK} strokeWidth={s * 0.14} strokeLinecap="round" />
            </g>
          );
        })}
      </g>
      {/* notes */}
      {notes.map((ev) => {
        const p = pos(ev);
        const x = xOf(ev.start);
        const y = yOf(p);
        const pitch = rows[ev.row];
        const c = colorOf(pitch);
        const open = ev.dur >= 4;
        const dotted = ev.dur === 3 || ev.dur === 6;
        const st = ev.dur === 8 ? null : stemOf(ev);
        const now = playAt !== null && playAt >= ev.start && playAt < ev.start + ev.dur;
        return (
          <g key={`n${ev.start}`} data-staff-note={ev.start}>
            {now && <circle cx={x} cy={y} r={s * 1.35} fill={c.color} opacity={0.3} />}
            {ledgerFor(p).map((l) => (
              <rect key={l} x={x - headW / 2 - s * 0.35} y={yOf(l) - 0.7} width={headW + s * 0.7} height={1.4} fill={INK} />
            ))}
            {st && <rect x={st.x - 0.65} y={Math.min(y, st.endY)} width={1.3} height={Math.abs(st.endY - y)} fill={INK} />}
            {st && ev.flag && (
              <path
                d={st.up ? `M${st.x} ${st.endY} c${s * 0.15} ${s * 0.9} ${s * 1.3} ${s * 1.1} ${s * 0.85} ${s * 2.6}` : `M${st.x} ${st.endY} c${s * 0.15} ${-s * 0.9} ${s * 1.3} ${-s * 1.1} ${s * 0.85} ${-s * 2.6}`}
                fill="none"
                stroke={INK}
                strokeWidth={s * 0.28}
                strokeLinecap="round"
              />
            )}
            {st && "beam" in st && st.beam && (
              <path
                d={`M${st.beam.xa - 0.65} ${st.beam.ea} L${st.beam.xb + 0.65} ${st.beam.ea + st.beam.slope} L${st.beam.xb + 0.65} ${st.beam.ea + st.beam.slope + (st.up ? 1 : -1) * s * 0.5} L${st.beam.xa - 0.65} ${st.beam.ea + (st.up ? 1 : -1) * s * 0.5} Z`}
                fill={INK}
              />
            )}
            {open ? (
              <>
                <ellipse cx={x} cy={y} rx={headW / 2 + 0.4} ry={s * 0.55} transform={`rotate(-20 ${x} ${y})`} fill={INK} />
                <ellipse cx={x} cy={y} rx={headW / 2 - s * 0.12} ry={s * 0.4} transform={`rotate(-20 ${x} ${y})`} fill={c.color} />
                <ellipse cx={x} cy={y} rx={headW / 2 - s * 0.42} ry={s * 0.17} transform={`rotate(-30 ${x} ${y})`} fill="#FFFFFF" />
              </>
            ) : (
              <path d={glyphPaths.noteheadBlack} transform={`translate(${x - headW / 2} ${y}) scale(${glyph})`} fill={c.color} stroke={INK} strokeWidth={GLYPH_UNITS_PER_SPACE * 0.07} />
            )}
            {dotted && <circle cx={x + headW / 2 + s * 0.5} cy={p % 2 === 0 ? yOf(p + 1) : y} r={s * 0.2} fill={INK} />}
            {names && (
              <text x={x} y={yOf(BOTTOM) + s * 0.9} textAnchor="middle" fontSize={s * 1.0} fontWeight={900} fill={c.shade}>
                {pitchName(pitch, names)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

// The whole melody as a sheet (4 bars a line), for the PNG export.
export const StaffSheet = forwardRef<SVGSVGElement, { song: Song; title: string; names: NameStyle | null }>(function StaffSheet({ song, title, names }, ref) {
  const bars = barsFor(song.settings.level);
  const perLine = Math.min(4, bars);
  const lineCount = Math.ceil(bars / perLine);
  const width = 1200;
  const s = 14;
  const lineH = staffHeight(s, !!names) + s * 1.5;
  const top = 70;
  const height = top + lineCount * lineH + 30;
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} fontFamily="Nunito, 'Helvetica Neue', Arial, sans-serif">
      <rect width={width} height={height} fill="#FFFFFF" />
      <text x={width / 2} y={44} textAnchor="middle" fontSize={30} fontWeight={900} fill={INK}>
        {title}
      </text>
      <g transform="translate(40 0)">
        {Array.from({ length: lineCount }, (_, i) => (
          <StaffLine key={i} song={song} fromBar={i * perLine} toBar={Math.min(bars, (i + 1) * perLine)} width={width - 80} space={s} names={names} showTime={i === 0} y={top + i * lineH} />
        ))}
      </g>
    </svg>
  );
});
