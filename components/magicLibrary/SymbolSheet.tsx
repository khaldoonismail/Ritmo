"use client";

import SymbolArt from "./SymbolArt";
import { SYMBOLS, named, type NameStyle } from "@/lib/magicLibrary/symbols";

// Every symbol with its name and meaning on one page, for checking the
// drawings and the wording (?screen=sheet&level=easy).
export default function SymbolSheet({ style, level, big = false }: { style: NameStyle; level?: string; big?: boolean }) {
  const list = SYMBOLS.filter((s) => !level || s.level === level);
  return (
    <main style={{ minHeight: "100dvh", background: "#FBF3E2", padding: 16, fontFamily: "var(--font-nunito), sans-serif" }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${big ? 360 : 170}px, 1fr))`, gap: 10 }}>
        {list.map((s) => (
          <div key={s.id} style={{ background: "#fff", borderRadius: 12, padding: 8, border: "2px solid #E6D6B0" }}>
            <div style={{ height: big ? 220 : 96 }}>
              <SymbolArt id={s.id} />
            </div>
            <div style={{ fontWeight: 900, fontSize: 14, marginTop: 4 }}>{named(s.name, style)}</div>
            <div style={{ fontWeight: 700, fontSize: 13, color: "#5B3A8E" }}>{named(s.meaning, style)}</div>
            <div style={{ fontWeight: 600, fontSize: 11.5, opacity: 0.75, marginTop: 2 }}>{named(s.explain, style)}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
