"use client";

import { useEffect, useState } from "react";
import { GUEST_PLAN_INFO, type PlanInfo } from "@/lib/plans";
import { accessToken } from "@/lib/auth/client";

// The viewer's plan (/api/plan/me): the signed-in teacher's, a student's
// teacher's, or Free for a guest. Asked once per page load and shared by
// every component that wants it. `null` while loading: show nothing locked
// yet, but don't start a locked level either.

let cached: PlanInfo | null = null;
let pending: Promise<PlanInfo> | null = null;
const listeners = new Set<(p: PlanInfo) => void>();

async function load(): Promise<PlanInfo> {
  try {
    const token = await accessToken();
    const res = await fetch("/api/plan/me", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!res.ok) return GUEST_PLAN_INFO;
    return (await res.json()) as PlanInfo;
  } catch {
    return GUEST_PLAN_INFO;
  }
}

export function refreshPlan(): Promise<PlanInfo> {
  pending = load().then((p) => {
    cached = p;
    listeners.forEach((l) => l(p));
    return p;
  });
  return pending;
}

export function usePlan(): PlanInfo | null {
  const [plan, setPlan] = useState<PlanInfo | null>(cached);
  useEffect(() => {
    listeners.add(setPlan);
    if (cached) setPlan(cached);
    else (pending ?? refreshPlan()).then(setPlan);
    return () => {
      listeners.delete(setPlan);
    };
  }, []);
  return plan;
}

// For tests and screenshots: set the plan without the network.
export function setPlanForTesting(p: PlanInfo | null): void {
  cached = p;
  if (p) listeners.forEach((l) => l(p));
}
