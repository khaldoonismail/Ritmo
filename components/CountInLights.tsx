"use client";

// The count-in as a row of beat lights (1 2 3 4), for every game that counts
// in before the music: small enough to sit in a top bar or above the tray,
// never over the notes. The light on the beat being counted is gold, a bit
// bigger and glowing; the beats already counted stay softly lit; the ones
// to come are dim. Each game also plays a soft click on every count, so the
// count-in can be followed by ear and by eye.

export interface CountInLightsProps {
  beats: number; // how many counts (2 to 6: the main beats of one bar)
  current: number; // the count being played, 1-based; 0 = not started yet
  size: number; // each light's diameter in pixels
  tone?: "dark" | "light"; // on a dark stage, or on a light card
  label?: string; // a word or two beside the lights ("Get ready")
}

export const COUNT_IN_GOLD = "#FFD21F";

export function CountInLights({ beats, current, size, tone = "dark", label }: CountInLightsProps) {
  const dim = tone === "dark" ? "rgba(255,255,255,0.16)" : "rgba(11,19,48,0.1)";
  const done = tone === "dark" ? "rgba(255,210,31,0.45)" : "rgba(242,140,40,0.35)";
  const ink = tone === "dark" ? "#fff" : "#0B1330";
  return (
    <div
      data-count-in=""
      data-count={current}
      role="status"
      aria-live="polite"
      aria-label={current > 0 ? `Count-in: ${current} of ${beats}` : "Count-in"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: Math.round(size * 0.22),
        padding: `${Math.round(size * 0.14)}px ${Math.round(size * 0.24)}px`,
        borderRadius: 999,
        background: tone === "dark" ? "rgba(11,19,48,0.78)" : "rgba(255,255,255,0.92)",
        boxShadow: tone === "dark" ? "0 3px 0 rgba(0,0,0,0.25)" : "0 3px 0 rgba(0,0,0,0.12)",
        pointerEvents: "none",
        whiteSpace: "nowrap",
      }}
    >
      {label && <span style={{ color: ink, fontWeight: 900, fontSize: size * 0.42, marginRight: size * 0.06 }}>{label}</span>}
      {Array.from({ length: beats }, (_, i) => {
        const n = i + 1;
        const on = n === current;
        return (
          <span
            key={n}
            data-beat={n}
            data-on={on ? "" : undefined}
            style={{
              width: size,
              height: size,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              fontSize: size * 0.58,
              fontWeight: 900,
              lineHeight: 1,
              background: on ? COUNT_IN_GOLD : n < current ? done : dim,
              color: on ? "#0B1330" : ink,
              opacity: on || n < current ? 1 : 0.75,
              transform: on ? "scale(1.14)" : undefined,
              boxShadow: on ? `0 0 ${Math.round(size * 0.35)}px ${COUNT_IN_GOLD}` : "none",
              transition: "transform .08s, background .08s",
            }}
          >
            {n}
          </span>
        );
      })}
    </div>
  );
}
