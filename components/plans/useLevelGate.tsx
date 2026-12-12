"use client";

import { useEffect, useState, type ReactNode } from "react";
import { isLevelLocked, type LockedFeature, type PlanInfo } from "@/lib/plans";
import { usePlan } from "@/lib/usePlan";
import { FullBadge, UnlockCard } from "@/components/plans/UnlockCard";

// Plans on a game's set-up screen (the level list before playing, Class
// mode). The in-game level chip (components/LevelChip.tsx) does the same by
// itself.
//
//   const gate = useLevelGate(level, (l) => setLevel(l));
//   <button onClick={() => gate.choose(key, () => setLevel(key))}>
//     Medium {gate.badge(key)}
//   </button>
//   {gate.card}
//
// With `current`/`reset`, a level that's locked (saved from before, or in
// the URL) goes back to Easy once the plan is known.

export function useLevelGate<L extends string>(current?: L, reset?: (level: L) => void, firstLevel = "easy" as L) {
  const info = usePlan();
  const [card, setCard] = useState<LockedFeature | null>(null);
  const locked = (key: string) => isLevelLocked(info?.plan, key, firstLevel);

  useEffect(() => {
    if (info && current !== undefined && reset && locked(current)) reset(firstLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, current]);

  return {
    info: info as PlanInfo | null,
    ready: info !== null,
    locked,
    // Run `apply` if the level is open, else show the unlock card.
    choose(key: string, apply: () => void) {
      if (locked(key)) setCard("level");
      else apply();
    },
    // A Full-only feature (Class mode, songs…): show its card.
    unlock(feature: LockedFeature) {
      setCard(feature);
    },
    badge(key: string, compact = false): ReactNode {
      return locked(key) ? <FullBadge compact={compact} /> : null;
    },
    card: card ? <UnlockCard feature={card} student={info?.viewer === "student"} onClose={() => setCard(null)} /> : null,
  };
}
