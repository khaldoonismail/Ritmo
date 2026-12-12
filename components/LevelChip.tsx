"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { colors, radius, solidShadow } from "@/lib/theme";
import { isLevelLocked } from "@/lib/plans";
import { usePlan } from "@/lib/usePlan";
import { FullBadge, UnlockCard } from "@/components/plans/UnlockCard";

// The level chip every game shows in its top bar while playing ("Hard ▾"),
// so a child can change the level right on the game screen and not only in
// the pause menu (which keeps its "Change level or game" too).
//
//   <LevelChip
//     options={levelOptions(LEVELS)}   // the game's own level names
//     value={level}
//     onChange={onLevel}               // leave out on homework: locked
//     inRound={() => phase === "playing"}
//     pause={pause} resume={resume}    // the same ones the ✕ uses
//     compact={compact}
//   />
//
// Tap → a small picker under the chip. Picking another level mid-round asks
// "Start again at Medium?" (Keep playing / Change level) first; with
// nothing started it changes at once. `onChange` starts the game again at
// the new level (the page remounts the game with the new settings).
//
// Homework: the teacher chose the level. With no `onChange` (or `locked`)
// the chip shows a 🔒 and a tap only says "Your teacher chose this level".
// Not used in Team Battle (the teacher controls it).
//
// Plans (lib/plans.ts): on Free, every level after the first (Medium, Hard)
// shows a 🔒 "Full version" badge in the picker, and picking one opens the
// kind "Unlock with Ritmo Full" card instead of changing level. A student
// gets their teacher's plan. Homework keeps the teacher's level as before.

export interface LevelOption<L extends string = string> {
  key: L;
  label: string;
}

// [{ key, label }] from a game's LEVELS table, in the table's order.
export function levelOptions<L extends string>(table: Record<L, { label: string }>): LevelOption<L>[] {
  return (Object.keys(table) as L[]).map((key) => ({ key, label: table[key].label }));
}

// For games whose level table has longer names (Note Reading, Note Runner).
export const EASY_MEDIUM_HARD: LevelOption<"easy" | "medium" | "hard">[] = [
  { key: "easy", label: "Easy" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Hard" },
];

export const TEACHER_LEVEL_MESSAGE = "Your teacher chose this level";

type Props<L extends string> = {
  options: LevelOption<L>[];
  value: L;
  // Starts the game again at this level. Leave out on homework: locked.
  onChange?: (level: L) => void;
  locked?: boolean;
  // Under "Start again at Medium?" (default "This round starts over.").
  restartNote?: string;
  // A label to show instead of the level's own (e.g. Rhythm Jump's "Custom").
  label?: string;
  // Is a round going (something would be lost)? Then ask first.
  inRound?: () => boolean;
  // Paused while the picker is open mid-round (as the ✕ does).
  pause?: () => void;
  resume?: () => void;
  compact?: boolean;
  // On a dark/green background (the quiz screens): a see-through chip.
  dark?: boolean;
  // The game's top-bar font size (the chip matches its neighbours).
  fontSize?: number | string;
  style?: CSSProperties;
};

type Open = null | { kind: "pick" } | { kind: "confirm"; level: string } | { kind: "locked" } | { kind: "unlock" };

export function LevelChip<L extends string>({
  options,
  value,
  onChange,
  locked: lockedProp,
  label,
  restartNote,
  inRound,
  pause,
  resume,
  compact = false,
  dark = false,
  fontSize,
  style,
}: Props<L>) {
  const locked = lockedProp || !onChange;
  const planInfo = usePlan();
  const firstLevel = options[0]?.key;
  // Free plan: Medium/Hard need Ritmo Full (not on homework: the teacher chose).
  const planLocked = (key: string) => !locked && isLevelLocked(planInfo?.plan, key, firstLevel);
  const [open, setOpen] = useState<Open>(null);
  const [anchor, setAnchor] = useState<{ top: number; left: number; right: number } | null>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const paused = useRef(false);
  const current = options.find((o) => o.key === value);
  const text = label ?? current?.label ?? value;

  const measure = () => {
    const r = chipRef.current?.getBoundingClientRect();
    if (r) setAnchor({ top: r.bottom + 8, left: r.left, right: r.right });
  };

  // Close without changing: resume if the picker paused the round.
  const close = () => {
    setOpen(null);
    if (paused.current) {
      paused.current = false;
      resume?.();
    }
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  const tap = () => {
    measure();
    if (locked) {
      setOpen(open?.kind === "locked" ? null : { kind: "locked" });
      return;
    }
    if (open) {
      close();
      return;
    }
    if (inRound?.() && pause && !paused.current) {
      pause();
      paused.current = true;
    }
    setOpen({ kind: "pick" });
  };

  const pick = (level: L) => {
    if (level === value) {
      close();
      return;
    }
    if (planLocked(level)) {
      setOpen({ kind: "unlock" });
      return;
    }
    if (inRound?.()) {
      setOpen({ kind: "confirm", level });
      return;
    }
    setOpen(null);
    paused.current = false;
    onChange?.(level);
  };

  const change = (level: L) => {
    setOpen(null);
    paused.current = false;
    onChange?.(level);
  };

  // While anything is open the game's own keys (Space, P, arrows, 1–4)
  // do nothing; Esc closes. Capture phase: before the game's handler.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Not preventDefault: Enter/Space still press the focused button.
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
    };
    window.addEventListener("keydown", onKey, true);
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  // The locked note goes away by itself.
  useEffect(() => {
    if (open?.kind !== "locked") return;
    const t = window.setTimeout(() => setOpen(null), 2800);
    return () => window.clearTimeout(t);
  }, [open]);

  const h = compact ? 44 : 48;
  const chip: CSSProperties = {
    height: h,
    minWidth: h,
    flex: "0 0 auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: compact ? 5 : 6,
    padding: compact ? "0 12px 0 14px" : "0 16px 0 18px",
    borderRadius: 999,
    border: "none",
    cursor: "pointer",
    pointerEvents: "auto",
    whiteSpace: "nowrap",
    fontFamily: "inherit",
    fontSize: fontSize ?? (compact ? 16 : 18),
    fontWeight: 900,
    lineHeight: 1,
    background: dark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.92)",
    color: dark ? colors.white : colors.textPrimary,
    boxShadow: dark ? "none" : "0 3px 0 rgba(0,0,0,0.12)",
    ...style,
  };

  return (
    <>
      <button
        ref={chipRef}
        type="button"
        onClick={tap}
        data-level-chip=""
        data-level={value}
        data-level-locked={locked ? "" : undefined}
        aria-haspopup={locked ? undefined : "dialog"}
        aria-expanded={open?.kind === "pick" || open?.kind === "confirm"}
        aria-label={locked ? `Level: ${text}. ${TEACHER_LEVEL_MESSAGE}.` : `Level: ${text}. Change level`}
        title={locked ? TEACHER_LEVEL_MESSAGE : "Change level"}
        style={chip}
      >
        {locked && (
          <span aria-hidden="true" style={{ fontSize: "0.85em" }}>
            🔒
          </span>
        )}
        <span>{text}</span>
        {!locked && (
          <svg aria-hidden="true" width="0.7em" height="0.7em" viewBox="0 0 12 12" fill="currentColor" style={{ display: "block", opacity: 0.75 }}>
            <path d="M1.5 3.5h9L6 9z" />
          </svg>
        )}
      </button>

      {open?.kind === "locked" && anchor && (
        <div
          role="status"
          data-level-locked-note=""
          data-no-tap=""
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setOpen(null)}
          style={{ ...popover(anchor, compact ? 230 : 260), padding: compact ? "10px 14px" : "12px 16px", fontWeight: 800, fontSize: compact ? 15 : 17, textAlign: "center", zIndex: 60 }}
        >
          🔒 {TEACHER_LEVEL_MESSAGE}
        </div>
      )}

      {open?.kind === "pick" && anchor && (
        <div
          data-level-picker=""
          data-no-tap=""
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(43,43,43,0.18)" }}
        >
          <div role="dialog" aria-label="Choose a level" style={{ ...popover(anchor, compact ? 200 : 230), padding: compact ? 8 : 10, display: "flex", flexDirection: "column", gap: compact ? 6 : 8 }}>
            {options.map((o) => {
              const on = o.key === value && !label;
              return (
                <button
                  key={o.key}
                  type="button"
                  autoFocus={on}
                  onClick={() => pick(o.key)}
                  data-level-option={o.key}
                  data-level-plan-locked={planLocked(o.key) ? "" : undefined}
                  aria-pressed={on}
                  style={{
                    minHeight: compact ? 46 : 54,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: compact ? "0 14px" : "0 18px",
                    borderRadius: 14,
                    border: on ? "none" : `2px solid ${colors.neutralGray}`,
                    background: on ? colors.blueText : colors.white,
                    color: on ? colors.white : colors.textPrimary,
                    fontFamily: "inherit",
                    fontSize: compact ? 18 : 20,
                    fontWeight: 900,
                    cursor: "pointer",
                  }}
                >
                  <span>{o.label}</span>
                  {on && <span aria-hidden="true">✓</span>}
                  {!on && planLocked(o.key) && <FullBadge compact={compact} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {open?.kind === "unlock" && (
        <UnlockCard feature="level" student={planInfo?.viewer === "student"} onClose={close} />
      )}

      {open?.kind === "confirm" && (
        <RestartConfirm
          label={options.find((o) => o.key === open.level)?.label ?? open.level}
          note={restartNote ?? "This round starts over."}
          onKeep={close}
          onChange={() => change(open.level as L)}
        />
      )}
    </>
  );
}

// Under the chip, kept on screen.
function popover(anchor: { top: number; left: number; right: number }, width: number): CSSProperties {
  const vw = typeof window === "undefined" ? 1024 : window.innerWidth;
  const left = Math.max(8, Math.min(anchor.left, vw - width - 8));
  return {
    position: "fixed",
    top: anchor.top,
    left,
    width,
    maxHeight: `calc(100dvh - ${anchor.top + 8}px)`,
    overflowY: "auto",
    boxSizing: "border-box",
    background: colors.background,
    color: colors.textPrimary,
    borderRadius: 18,
    boxShadow: "0 6px 0 rgba(0,0,0,0.15), 0 10px 30px rgba(0,0,0,0.18)",
  };
}

// "Start again at Medium?": Keep playing (big, focused) or Change level.
function RestartConfirm({ label, note, onKeep, onChange }: { label: string; note: string; onKeep: () => void; onChange: () => void }) {
  const keepRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => keepRef.current?.focus(), []);
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="level-restart-title"
      data-level-confirm=""
      data-no-tap=""
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onKeep();
      }}
      style={{ position: "fixed", inset: 0, zIndex: 61, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(43,43,43,0.45)" }}
    >
      <div
        style={{
          background: colors.background,
          color: colors.textPrimary,
          borderRadius: 20,
          padding: "min(1.4rem, 4.5vh) 1.25rem",
          width: "min(360px, 100%)",
          maxHeight: "100%",
          overflowY: "auto",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: "min(0.8rem, 2.6vh)",
          textAlign: "center",
          boxShadow: "0 6px 0 rgba(0,0,0,0.15)",
        }}
      >
        <h2 id="level-restart-title" style={{ margin: 0, fontSize: "1.45rem", fontWeight: 900 }}>
          Start again at {label}?
        </h2>
        <p style={{ margin: 0, fontWeight: 700, opacity: 0.7 }}>{note}</p>
        <button
          ref={keepRef}
          type="button"
          onClick={onKeep}
          style={{
            fontSize: "1.2rem",
            fontWeight: 900,
            padding: "0.85rem",
            minHeight: 54,
            borderRadius: radius.button,
            border: "none",
            background: colors.greenButton,
            boxShadow: solidShadow(4, colors.greenButtonShadow),
            color: colors.white,
            cursor: "pointer",
          }}
        >
          Keep playing
        </button>
        <button
          type="button"
          onClick={onChange}
          data-level-change=""
          style={{
            fontSize: "1.05rem",
            fontWeight: 800,
            padding: "0.7rem",
            minHeight: 48,
            borderRadius: radius.button,
            border: `2px solid ${colors.blueText}`,
            background: colors.white,
            color: colors.blueText,
            cursor: "pointer",
          }}
        >
          Change level
        </button>
      </div>
    </div>
  );
}
