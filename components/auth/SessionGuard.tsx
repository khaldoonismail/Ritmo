"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authedFetch, accessToken } from "@/lib/auth/client";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

// One active session per teacher (supabase/migrations/0035): every teacher
// page asks the server each minute, and when the tab comes back, whether
// this browser's session is still the active one. If the teacher signed in
// somewhere else (or the session expired, or this device was removed), the
// database already refuses this session; here we sign out and explain.

type Status = { active: boolean; reason: string | null; kind: string; admin: boolean };
let last: Status | null = null;
const listeners = new Set<(s: Status) => void>();

export function useSessionStatus(): Status | null {
  const [s, setS] = useState<Status | null>(last);
  useEffect(() => {
    listeners.add(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

export default function SessionGuard() {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    async function check() {
      if (!(await accessToken())) return;
      const res = await authedFetch("/api/auth/session").catch(() => null);
      if (!res || !res.ok || stopped) return;
      const s = (await res.json()) as Status;
      last = s;
      listeners.forEach((l) => l(s));
      if (!s.active && s.reason !== "signed_out") {
        await createBrowserSupabaseClient().auth.signOut({ scope: "local" }).catch(() => undefined);
        router.replace(`/accounts/login?ended=${encodeURIComponent(s.reason || "replaced")}`);
      }
    }
    check();
    const t = window.setInterval(check, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}

export const ENDED_TEXT: Record<string, string> = {
  replaced: "You were signed out because your account was signed in on another device. Ritmo can be open on one device at a time (plus a class screen paired from it).",
  expired: "Your session ended. Please sign in again.",
  device_removed: "This device was removed from your account. Sign in again to add it back.",
  admin: "You were signed out by Ritmo support.",
};
