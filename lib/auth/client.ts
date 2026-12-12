"use client";

import { REMEMBER_KEY, createBrowserSupabaseClient } from "@/lib/supabase/client";

// Browser helpers for teacher sign-in (app/accounts/*).

export interface SignInTokens {
  access_token: string;
  refresh_token: string;
}

// Keep the session the server made (app/api/auth/*) in this browser.
export async function keepSession(session: SignInTokens, remember: boolean): Promise<void> {
  try {
    // Clear any older session from both stores first.
    for (const store of [window.localStorage, window.sessionStorage]) {
      for (const k of Object.keys(store)) if (k.startsWith("sb-") && k.endsWith("-auth-token")) store.removeItem(k);
    }
    window.localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0");
  } catch {
    // Storage unavailable: the session still works for this page.
  }
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.auth.setSession(session);
  if (error) throw error;
}

export async function accessToken(): Promise<string | null> {
  const supabase = createBrowserSupabaseClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

// fetch() with the teacher's token.
export async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await accessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(url, { ...init, headers, cache: "no-store" });
}

export async function postJson<T = Record<string, unknown>>(url: string, body: unknown, method = "POST"): Promise<{ status: number; data: T }> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

export async function signOutEverywhereHere(): Promise<void> {
  await authedFetch("/api/auth/session", { method: "DELETE" }).catch(() => undefined);
  const supabase = createBrowserSupabaseClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
}

// Friendly words for the API's error codes.
export function authErrorText(error: string | undefined, extra?: { retryInSeconds?: number; attemptsLeft?: number }): string {
  switch (error) {
    case "bad_email":
      return "Please check your email address.";
    case "no_account":
      return "There's no Ritmo account with this email yet. Create one below — it's free.";
    case "has_account":
      return "You already have an account with this email. Sign in instead.";
    case "no_name":
      return "Please write your name.";
    case "bad_phone":
      return "That phone number doesn't look right. Check it, or leave it empty — it's optional.";
    case "wait":
      return `Please wait ${extra?.retryInSeconds ?? 60} seconds before asking for another code.`;
    case "too_many":
      return "Too many tries. Please wait a little while and try again.";
    case "wrong":
      return extra?.attemptsLeft !== undefined
        ? `That code isn't right. ${extra.attemptsLeft} ${extra.attemptsLeft === 1 ? "try" : "tries"} left.`
        : "That code isn't right.";
    case "too_many_attempts":
      return "That code was tried too many times. Send a new code.";
    case "expired":
      return "That code has expired (codes work for 10 minutes). Send a new code.";
    case "used":
    case "none":
      return "That code was already used or replaced. Send a new code.";
    case "wrong_password":
      return "Email or password isn't right. You can also sign in with an email code.";
    case "email_failed":
      return "We couldn't send the email just now. Please try again in a minute.";
    case "change_limit":
      return "You've already changed devices twice this month. Please contact us and we'll help.";
    default:
      return "Something went wrong. Please try again.";
  }
}
