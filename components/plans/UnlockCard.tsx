"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { CONTACT_URL, UNLOCK_TEXT, type LockedFeature } from "@/lib/plans";

// The kind card every locked feature shows instead of an error: what Ritmo
// Full adds, and "Contact us" (no payment yet). For a student (Music
// Island, homework) it says to ask the teacher, with no button to buy.
//
//   {locked && <UnlockCard feature="level" onClose={() => setLocked(null)} />}
//   <UnlockCard feature="classes" inline />      // as a card in the page

export function UnlockCard({
  feature,
  onClose,
  inline = false,
  student = false,
  style,
}: {
  feature: LockedFeature;
  onClose?: () => void;
  inline?: boolean;
  student?: boolean;
  style?: CSSProperties;
}) {
  const text = UNLOCK_TEXT[feature];
  const closeRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!inline) closeRef.current?.focus();
  }, [inline]);
  useEffect(() => {
    if (inline || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [inline, onClose]);

  const card = (
    <div
      data-unlock-card={feature}
      role={inline ? "note" : "dialog"}
      aria-modal={inline ? undefined : true}
      aria-labelledby={`unlock-${feature}`}
      style={{
        background: colors.white,
        color: colors.textPrimary,
        borderRadius: 22,
        padding: "1.4rem 1.25rem 1.2rem",
        width: inline ? "100%" : "min(380px, 100%)",
        boxSizing: "border-box",
        textAlign: "center",
        boxShadow: inline ? solidShadow(4, colors.rosterCardShadow) : "0 6px 0 rgba(0,0,0,0.15), 0 14px 40px rgba(0,0,0,0.2)",
        display: "flex",
        flexDirection: "column",
        gap: "0.65rem",
        ...style,
      }}
    >
      <div aria-hidden="true" style={{ fontSize: "2.2rem", lineHeight: 1 }}>
        ✨
      </div>
      <div style={{ fontSize: "0.8rem", fontWeight: 900, letterSpacing: "0.06em", textTransform: "uppercase", color: colors.orange }}>
        Unlock with Ritmo Full
      </div>
      <h2 id={`unlock-${feature}`} style={{ margin: 0, fontSize: "1.3rem", fontWeight: 900, lineHeight: 1.25 }}>
        {text.title}
      </h2>
      <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
        {student ? "Ask your teacher about Ritmo Full — it opens this for the whole class." : text.body}
      </p>
      {!student && (
        <Link
          href={CONTACT_URL}
          data-unlock-contact=""
          style={{
            marginTop: "0.3rem",
            fontSize: "1.05rem",
            fontWeight: 900,
            padding: "0.8rem",
            borderRadius: radius.button,
            background: colors.orange,
            boxShadow: solidShadow(4, colors.orangeShadow),
            color: colors.white,
            textDecoration: "none",
          }}
        >
          Contact us
        </Link>
      )}
      {onClose && (
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          style={{
            fontSize: "0.95rem",
            fontWeight: 800,
            padding: "0.6rem",
            borderRadius: radius.button,
            border: `2px solid ${colors.neutralGray}`,
            background: colors.white,
            color: colors.textPrimary,
            cursor: "pointer",
          }}
        >
          {inline ? "Close" : "Not now"}
        </button>
      )}
    </div>
  );

  if (inline) return card;
  return (
    <div
      data-no-tap=""
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{ position: "fixed", inset: 0, zIndex: 80, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(43,43,43,0.45)" }}
    >
      {card}
    </div>
  );
}

// The small "🔒 Full version" badge on a locked level or option.
export function FullBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      data-full-badge=""
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: compact ? "2px 7px" : "3px 9px",
        borderRadius: 999,
        background: "#FFF1E3",
        color: "#B4570F",
        fontSize: compact ? 12 : 13,
        fontWeight: 900,
        whiteSpace: "nowrap",
        lineHeight: 1.3,
      }}
    >
      <span aria-hidden="true">🔒</span> Full version
    </span>
  );
}
