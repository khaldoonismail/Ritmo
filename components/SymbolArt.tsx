import { symbolSvg } from "@/lib/symbolDetective";

// One Symbol Detective symbol (lib/symbolDetective), drawn like Class Mode
// draws it: an engraved symbol on a white card. The SVG is Ritmo's own
// markup from a fixed list (never user text), so it is safe to insert.
export default function SymbolArt({ id, maxWidth = 300, height = 150 }: { id: string | null | undefined; maxWidth?: number | string; height?: number }) {
  const svg = id ? symbolSvg(id) : "";
  if (!svg) return null;
  return (
    <div
      role="img"
      aria-label="A music symbol"
      style={{
        width: "100%",
        maxWidth,
        height,
        margin: "0 auto",
        padding: "0.75rem 1rem",
        boxSizing: "border-box",
        background: "#ffffff",
        borderRadius: 16,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <span
        className="ritmo-symbol-art"
        style={{ display: "block", width: "100%", height: "100%" }}
        dangerouslySetInnerHTML={{ __html: svg.replace('class="sym"', 'style="width:100%;height:100%;display:block" preserveAspectRatio="xMidYMid meet"') }}
      />
    </div>
  );
}
