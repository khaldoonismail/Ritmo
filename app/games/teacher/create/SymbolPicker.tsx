"use client";

import SymbolArt from "@/components/SymbolArt";
import { SYMBOLS, SYMBOL_GROUPS, symbolText, type NoteNames } from "@/lib/symbolDetective";
import { colors, radius, solidShadow } from "@/lib/theme";

// Create a Game, Symbol Detective: every symbol Class Mode knows, in its
// three groups. Tap a card to put the symbol in the game.
export default function SymbolPicker({
  symbols,
  names,
  onChange,
}: {
  symbols: string[];
  names: NoteNames;
  onChange: (symbols: string[]) => void;
}) {
  const chosen = new Set(symbols);
  const toggle = (id: string) => onChange(chosen.has(id) ? symbols.filter((s) => s !== id) : [...symbols, id]);
  const chip: React.CSSProperties = {
    fontSize: "0.75rem",
    fontWeight: 800,
    padding: "0.3rem 0.65rem",
    borderRadius: radius.pill,
    border: "none",
    background: colors.blueBackground,
    color: colors.blueText,
    cursor: "pointer",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}>
      {SYMBOL_GROUPS.map((label, g) => {
        const group = SYMBOLS.filter((s) => s.group === g);
        const n = group.filter((s) => chosen.has(s.id)).length;
        return (
          <section key={label} style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
              <span style={{ fontWeight: 900 }}>{label}</span>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, opacity: 0.6, marginRight: "auto" }}>
                {n} of {group.length}
              </span>
              <button type="button" style={chip} onClick={() => onChange([...symbols.filter((s) => !group.some((x) => x.id === s)), ...group.map((x) => x.id)])}>
                All
              </button>
              <button
                type="button"
                style={{ ...chip, background: colors.scoreBoxBg, color: colors.textPrimary }}
                onClick={() => onChange(symbols.filter((s) => !group.some((x) => x.id === s)))}
              >
                None
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: "0.55rem" }}>
              {group.map((s) => {
                const on = chosen.has(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(s.id)}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "stretch",
                      gap: "0.3rem",
                      padding: "0.45rem",
                      borderRadius: radius.iconSquare,
                      border: on ? `2px solid ${colors.blueText}` : `2px solid ${colors.inputBorder}`,
                      background: on ? colors.blueBackground : colors.white,
                      boxShadow: on ? solidShadow(3, colors.gamesCardShadow) : "none",
                      cursor: "pointer",
                      opacity: on ? 1 : 0.7,
                      color: colors.textPrimary,
                      fontFamily: "inherit",
                    }}
                  >
                    <SymbolArt id={s.id} height={64} />
                    <span style={{ fontSize: "0.75rem", fontWeight: 800, lineHeight: 1.2 }}>{symbolText(s.name, names)}</span>
                    <span style={{ fontSize: "0.68rem", fontWeight: 600, opacity: 0.65, lineHeight: 1.2 }}>{symbolText(s.meaning, names)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
