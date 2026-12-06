"use client";

import { useEffect, useState } from "react";
import SymbolSheet from "@/components/magicLibrary/SymbolSheet";
import MagicLibraryMockup, { type MockScreen } from "@/components/magicLibrary/MagicLibraryMockup";
import type { Level, NameStyle } from "@/lib/magicLibrary/symbols";

// Magic Library (Symbol Match), stage 1: an unlisted page with the game's
// MOCKUP screens for review (no database, not in the game registry yet).
//   ?screen=pairs | quick | reverse | hear | wrong | class | sheet
//   &level=easy|medium|hard  &names=uk|us  (&big=1 on the sheet)

const SCREENS: MockScreen[] = ["pairs", "quick", "reverse", "hear", "wrong", "class"];
const LEVELS: Level[] = ["easy", "medium", "hard"];

export default function MagicLibraryPage() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  if (!q) return null;
  const names: NameStyle = q.get("names") === "us" ? "us" : "uk";
  const lv = q.get("level");
  const level = LEVELS.includes(lv as Level) ? (lv as Level) : undefined;
  const screen = q.get("screen") ?? "pairs";
  if (screen === "sheet") return <SymbolSheet style={names} level={level} big={q.get("big") === "1"} />;
  return <MagicLibraryMockup screen={SCREENS.includes(screen as MockScreen) ? (screen as MockScreen) : "pairs"} level={level} names={names} />;
}
