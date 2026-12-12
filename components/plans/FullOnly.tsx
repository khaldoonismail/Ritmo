"use client";

import type { ReactNode } from "react";
import { usePlan } from "@/lib/usePlan";
import { UnlockCard } from "@/components/plans/UnlockCard";
import type { LockedFeature, Plan } from "@/lib/plans";

// Shows `children` when the teacher's plan has the feature, else the kind
// "Unlock with Ritmo Full" card. Nothing while the plan is loading.
//   <FullOnly feature="detailed_results"><WeeklyReport /></FullOnly>

const HAS: Partial<Record<LockedFeature, (p: Plan) => boolean>> = {
  detailed_results: (p) => p.detailed_results,
  class_mode: (p) => p.class_mode,
  level: (p) => p.all_levels,
};

export function FullOnly({ feature, children }: { feature: LockedFeature; children: ReactNode }) {
  const info = usePlan();
  if (!info) return null;
  const has = HAS[feature]?.(info.plan) ?? info.plan.id !== "free";
  if (has) return <>{children}</>;
  return (
    <div style={{ width: "min(420px, 100%)" }}>
      <UnlockCard inline feature={feature} student={info.viewer === "student"} />
    </div>
  );
}
