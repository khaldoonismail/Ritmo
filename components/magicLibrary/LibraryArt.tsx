import type { CSSProperties } from "react";
import { BRAVURA } from "@/lib/magicLibrary/bravura";

// Magic Library's look: a cosy library at night. Plum walls, warm wooden
// bookcases, candle glow, a full moon and stars in the round window, books floating by and
// Professor Hoot, the friendly owl. Plain 2D SVG with a few CSS keyframes
// (off with reduced motion), light enough for old tablets.

export const LIB = {
  wallTop: "#2B1F3F",
  wallBottom: "#3E2C57",
  wood: "#8A5A35",
  woodDark: "#5C3A21",
  woodLight: "#B07A4C",
  glow: "#FFD98A",
  gold: "#E8C468",
  goldDark: "#B8923A",
  parchment: "#FFF6E0",
  parchmentEdge: "#E7CF9C",
  parchmentShadow: "#B99558",
  leather: "#7A2E3A",
  leatherDark: "#561D27",
  ink: "#2A2238",
  plumText: "#5B3A8E",
  good: "#3E9160",
  goodBg: "#E6F6EA",
  oops: "#C9644F",
  oopsBg: "#FDECE6",
  cream: "#FFF3D6",
} as const;

const SPINES = ["#B8473E", "#3F7F6E", "#C99A3B", "#4A6FA5", "#7E4D8C", "#D07A3A", "#2F5D57", "#9C3F5C"];

// Deterministic "random" so server and client draw the same shelves.
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function ShelfBooks({ x, y, w, seed }: { x: number; y: number; w: number; seed: number }) {
  const rnd = rand(seed);
  const books: JSX.Element[] = [];
  let cx = x + 6;
  let i = 0;
  while (cx < x + w - 24) {
    const bw = 14 + rnd() * 14;
    const bh = 58 + rnd() * 34;
    const col = SPINES[Math.floor(rnd() * SPINES.length)];
    const lean = rnd() < 0.12 && cx + bw + 20 < x + w;
    books.push(
      <g key={i++} transform={lean ? `rotate(-12 ${cx + bw} ${y})` : undefined}>
        <rect x={cx} y={y - bh} width={bw} height={bh} rx={2} fill={col} />
        <rect x={cx + 2} y={y - bh + 10} width={bw - 4} height={3} fill={LIB.gold} opacity={0.7} />
        <rect x={cx + 2} y={y - 16} width={bw - 4} height={3} fill={LIB.gold} opacity={0.5} />
      </g>,
    );
    cx += bw + (lean ? 12 : 1.5);
  }
  return <g>{books}</g>;
}

function Bookcase({ x, w, seed }: { x: number; w: number; seed: number }) {
  const shelves = [250, 400, 550, 700, 850];
  return (
    <g>
      <rect x={x} y={90} width={w} height={830} fill={LIB.woodDark} />
      <rect x={x + 14} y={110} width={w - 28} height={800} fill="#3A2416" />
      {shelves.map((sy, i) => (
        <g key={sy}>
          <ShelfBooks x={x + 14} y={sy} w={w - 28} seed={seed * 7 + i} />
          <rect x={x + 8} y={sy} width={w - 16} height={14} fill={LIB.wood} />
          <rect x={x + 8} y={sy + 14} width={w - 16} height={4} fill={LIB.woodDark} />
        </g>
      ))}
      <rect x={x - 8} y={78} width={w + 16} height={22} rx={4} fill={LIB.woodLight} />
      <rect x={x} y={90} width={14} height={830} fill={LIB.wood} />
      <rect x={x + w - 14} y={90} width={14} height={830} fill={LIB.wood} />
    </g>
  );
}

function Candle({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y - 34} r={70} fill="url(#ml-glow)" />
      <rect x={x - 7} y={y - 26} width={14} height={30} rx={3} fill="#F4E6C8" />
      <path d={`M${x} ${y - 46} C${x + 7} ${y - 36} ${x + 5} ${y - 28} ${x} ${y - 27} C${x - 5} ${y - 28} ${x - 7} ${y - 36} ${x} ${y - 46}Z`} fill="#FFB938" />
      <path d={`M${x - 16} ${y + 4} H${x + 16} L${x + 10} ${y + 12} H${x - 10}Z`} fill={LIB.goldDark} />
    </g>
  );
}

// The room, filling its parent (position: absolute; inset: 0).
export function LibraryBackdrop({ dim = 0.35 }: { dim?: number }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" style={{ width: "100%", height: "100%", display: "block" }}>
        <defs>
          <linearGradient id="ml-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={LIB.wallTop} />
            <stop offset="1" stopColor={LIB.wallBottom} />
          </linearGradient>
          <radialGradient id="ml-glow">
            <stop offset="0" stopColor={LIB.glow} stopOpacity="0.55" />
            <stop offset="1" stopColor={LIB.glow} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ml-moon" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#3B4C86" />
            <stop offset="1" stopColor="#1B2350" />
          </radialGradient>
        </defs>
        <rect width="1600" height="1000" fill="url(#ml-wall)" />
        {/* wallpaper dots */}
        {Array.from({ length: 60 }, (_, i) => (
          <circle key={i} cx={300 + (i % 12) * 90 + ((i / 12) | 0) % 2 * 45} cy={140 + ((i / 12) | 0) * 120} r={3} fill="#ffffff" opacity={0.05} />
        ))}
        {/* round window with the moon */}
        <circle cx={800} cy={150} r={92} fill={LIB.woodDark} />
        <circle cx={800} cy={150} r={80} fill="url(#ml-moon)" />
        {/* a full round moon (never a crescent) and twinkling stars */}
        <circle cx={826} cy={126} r={34} fill="#FFF3C4" opacity={0.18} />
        <circle cx={826} cy={126} r={24} fill="#FFF3C4" />
        <circle cx={818} cy={120} r={4} fill="#EADFB0" />
        <circle cx={832} cy={134} r={5} fill="#EADFB0" />
        {[[760, 110], [770, 190], [835, 185], [745, 160]].map(([sx, sy], i) => (
          <circle key={i} cx={sx} cy={sy} r={2.2} fill="#FFF3C4" />
        ))}
        <rect x={796} y={70} width={8} height={160} fill={LIB.woodDark} />
        <rect x={720} y={146} width={160} height={8} fill={LIB.woodDark} />
        <Bookcase x={-20} w={300} seed={3} />
        <Bookcase x={1320} w={300} seed={11} />
        <Candle x={420} y={330} />
        <Candle x={1180} y={330} />
        {/* floor and rug */}
        <rect y={920} width={1600} height={80} fill={LIB.woodDark} />
        <ellipse cx={800} cy={960} rx={480} ry={36} fill="#7E3446" />
        <ellipse cx={800} cy={960} rx={440} ry={26} fill="none" stroke={LIB.gold} strokeWidth={4} opacity={0.6} />
        <rect width="1600" height="1000" fill="#140C22" opacity={dim} />
      </svg>
      <FloatingBook style={{ left: "16%", top: "9%", animationDelay: "0s" }} color="#4A6FA5" />
      <FloatingBook style={{ right: "17%", top: "14%", animationDelay: "-2.2s" }} color="#B8473E" />
      <FloatingBook style={{ left: "30%", bottom: "6%", animationDelay: "-4s", width: 34 }} color="#3F7F6E" />
      <style>{`
        @keyframes ml-float { 0%,100% { transform: translateY(0) rotate(-6deg) } 50% { transform: translateY(-14px) rotate(4deg) } }
        @keyframes ml-flap { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(0.55) } }
        @keyframes ml-shake { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-7px) } 40% { transform: translateX(6px) } 60% { transform: translateX(-4px) } 80% { transform: translateX(3px) } }
        @keyframes ml-pop { 0% { transform: scale(0.86) rotateY(70deg) } 100% { transform: scale(1) rotateY(0) } }
        .ml-pop { animation: ml-pop .22s ease-out 1; }
        @keyframes ml-twinkle { 0%,100% { opacity: .25 } 50% { opacity: 1 } }
        .ml-float { animation: ml-float 6s ease-in-out infinite; }
        .ml-flap { transform-origin: 50% 100%; animation: ml-flap 0.9s ease-in-out infinite; }
        .ml-shake { animation: ml-shake .5s ease-in-out 1; }
        @media (prefers-reduced-motion: reduce) { .ml-float, .ml-flap, .ml-shake, .ml-pop { animation: none !important; } }
      `}</style>
    </div>
  );
}

// A small book flying with page-wings.
export function FloatingBook({ style, color }: { style?: CSSProperties; color: string }) {
  return (
    <svg className="ml-float" viewBox="0 0 60 40" style={{ position: "absolute", width: 46, ...style }} aria-hidden="true">
      <g className="ml-flap">
        <path d="M30 26 C20 10 8 8 2 12 C8 18 18 24 30 28Z" fill="#FFF6E0" />
        <path d="M30 26 C40 10 52 8 58 12 C52 18 42 24 30 28Z" fill="#FFF6E0" />
      </g>
      <path d="M14 24 L30 30 L46 24 L46 32 L30 38 L14 32Z" fill={color} />
      <path d="M30 30 V38" stroke={LIB.gold} strokeWidth={1.5} />
    </svg>
  );
}

export type OwlMood = "idle" | "happy" | "think" | "oops";

// Professor Hoot, the library owl, perched on a stack of books.
export function Owl({ mood = "idle", style, books = true }: { mood?: OwlMood; style?: CSSProperties; books?: boolean }) {
  const eye = (cx: number) => {
    if (mood === "happy")
      return <path d={`M${cx - 9} ${52} Q${cx} ${42} ${cx + 9} ${52}`} fill="none" stroke={LIB.ink} strokeWidth={4} strokeLinecap="round" />;
    const py = mood === "think" ? 46 : 51;
    const px = mood === "think" ? cx + 3 : cx;
    return (
      <g>
        <circle cx={cx} cy={50} r={13} fill="#fff" />
        <circle cx={px} cy={py} r={7} fill={LIB.ink} />
        <circle cx={px + 2.5} cy={py - 2.5} r={2.3} fill="#fff" />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 120 150" style={style} role="img" aria-label="Professor Hoot the owl">
      {books && (
        <g>
          <rect x={14} y={128} width={92} height={14} rx={3} fill="#4A6FA5" />
          <rect x={20} y={116} width={80} height={13} rx={3} fill="#B8473E" />
          <rect x={20} y={120} width={80} height={3} fill={LIB.gold} opacity={0.7} />
          <rect x={14} y={132} width={92} height={3} fill={LIB.gold} opacity={0.7} />
        </g>
      )}
      {/* ear tufts and body */}
      <path d="M28 30 L22 6 L44 22Z" fill="#7C5233" />
      <path d="M92 30 L98 6 L76 22Z" fill="#7C5233" />
      <ellipse cx={60} cy={70} rx={40} ry={48} fill="#9B6B43" />
      <ellipse cx={60} cy={86} rx={26} ry={30} fill="#E9D3AE" />
      {[78, 90, 102].map((y) => (
        <path key={y} d={`M${48} ${y} q4 4 8 0 q4 4 8 0 q4 4 8 0`} fill="none" stroke="#C9A97A" strokeWidth={2} />
      ))}
      {/* wings */}
      <path d={mood === "happy" ? "M22 62 C2 52 0 34 8 26 C14 44 20 52 28 56Z" : "M22 60 C10 72 12 96 26 108 C24 90 24 74 28 64Z"} fill="#7C5233" />
      <path d={mood === "happy" ? "M98 62 C118 52 120 34 112 26 C106 44 100 52 92 56Z" : "M98 60 C110 72 108 96 94 108 C96 90 96 74 92 64Z"} fill="#7C5233" />
      {/* face */}
      <path d="M26 50 C26 30 56 26 60 40 C64 26 94 30 94 50 C94 68 70 72 60 64 C50 72 26 68 26 50Z" fill="#C79A6A" />
      {eye(44)}
      {eye(76)}
      <circle cx={44} cy={50} r={15.5} fill="none" stroke={LIB.gold} strokeWidth={3} />
      <circle cx={76} cy={50} r={15.5} fill="none" stroke={LIB.gold} strokeWidth={3} />
      <path d="M59.5 50 H60.5" stroke={LIB.gold} strokeWidth={3} />
      <path d={mood === "oops" ? "M55 62 L65 62 L60 70Z" : "M54 60 L66 60 L60 70Z"} fill="#F0A13A" />
      {/* feet */}
      <path d="M44 116 l-4 4 M48 116 v5 M52 116 l4 4 M68 116 l-4 4 M72 116 v5 M76 116 l4 4" stroke="#F0A13A" strokeWidth={3} strokeLinecap="round" />
    </svg>
  );
}

// A sparkle star (matched pairs, stars earned).
export function Sparkle({ size = 18, color = LIB.gold, style }: { size?: number; color?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} style={style} aria-hidden="true">
      <path d="M10 0 L12.4 7.6 L20 10 L12.4 12.4 L10 20 L7.6 12.4 L0 10 L7.6 7.6Z" fill={color} />
    </svg>
  );
}

// The back of a Memory card: a little leather book cover.
export function CardBackArt() {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden="true">
      <rect width="100" height="100" fill={LIB.leather} />
      <rect x="7" y="7" width="86" height="86" rx="4" fill="none" stroke={LIB.gold} strokeWidth="2" opacity="0.85" vectorEffect="non-scaling-stroke" />
      <rect x="0" y="0" width="7" height="100" fill={LIB.leatherDark} />
    </svg>
  );
}

// The emblem on a Memory card's back: a golden treble clef (Bravura) in a
// circle, with small sparkles.
export function CardEmblem({ size }: { size: number }) {
  const k = 26 / 2529; // the clef's height (2529 font units) → 26 of 40
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-42%, -50%)" }} aria-hidden="true">
      <circle cx={20} cy={20} r={17.5} fill="none" stroke={LIB.gold} strokeWidth={1.6} opacity={0.85} />
      <path d={BRAVURA.gClef} transform={`translate(${20 - (966 * k) / 2} ${7 + 1581 * k}) scale(${k})`} fill={LIB.gold} />
      {[[9.5, 11, 2.4], [31, 13, 1.8], [30, 29, 2.2]].map(([x, y, r], i) => (
        <path key={i} d={`M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3}Z`} fill={LIB.gold} />
      ))}
    </svg>
  );
}
