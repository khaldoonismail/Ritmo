// The sign-in rules, as plain functions (no database), so
// scripts/check-plans.ts can test every one: email codes, rate limits,
// trusted devices, device changes, session length and the admin page's
// "unusual pattern" flags. The API routes (app/api/auth/*) feed them rows.

export const CODE_LENGTH = 6;
export const CODE_TTL_MS = 10 * 60_000; // a code works for 10 minutes
export const CODE_MAX_ATTEMPTS = 5; // then it's dead; ask for a new one
export const RESEND_AFTER_MS = 60_000; // "Send a new code" after 60 s
export const SENDS_PER_EMAIL_PER_HOUR = 5;
export const SENDS_PER_IP_PER_HOUR = 20;
export const VERIFIES_PER_IP_PER_10_MIN = 30;
export const PASSWORD_TRIES_PER_IP_PER_10_MIN = 10;

export const MAX_DEVICES = 3;
export const DEVICE_CHANGES_PER_MONTH = 2;

export const REMEMBER_MS = 30 * 86_400_000; // "Remember this device for 30 days"
export const SESSION_MS = 12 * 3_600_000; // otherwise: 12 hours, ends with the browser
export const PAIR_CODE_TTL_MS = 5 * 60_000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length <= 254;
}

// --- sending a code ------------------------------------------------------------

export interface SendHistory {
  lastSentAt: Date | null; // the newest code for this email
  sentToEmailLastHour: number;
  sentFromIpLastHour: number;
}

export type SendDecision = { ok: true } | { ok: false; reason: "wait"; retryInMs: number } | { ok: false; reason: "too_many" };

export function canSendCode(h: SendHistory, now: Date = new Date()): SendDecision {
  if (h.lastSentAt) {
    const since = now.getTime() - h.lastSentAt.getTime();
    if (since < RESEND_AFTER_MS) return { ok: false, reason: "wait", retryInMs: RESEND_AFTER_MS - since };
  }
  if (h.sentToEmailLastHour >= SENDS_PER_EMAIL_PER_HOUR) return { ok: false, reason: "too_many" };
  if (h.sentFromIpLastHour >= SENDS_PER_IP_PER_HOUR) return { ok: false, reason: "too_many" };
  return { ok: true };
}

// --- checking a code -----------------------------------------------------------

export interface CodeRow {
  expires_at: string;
  attempts: number;
  max_attempts: number;
  consumed_at: string | null;
}

export type CodeDecision = "ok" | "wrong" | "expired" | "used" | "too_many_attempts" | "none";

// `matches`: did the typed code's hash equal the row's? Attempts are counted
// before this is called for a wrong code, so the 5th wrong try kills it.
export function checkCode(row: CodeRow | null, matches: boolean, now: Date = new Date()): CodeDecision {
  if (!row) return "none";
  if (row.consumed_at) return "used";
  if (new Date(row.expires_at).getTime() <= now.getTime()) return "expired";
  if (row.attempts >= row.max_attempts) return "too_many_attempts";
  return matches ? "ok" : "wrong";
}

export function attemptsLeft(row: CodeRow): number {
  return Math.max(0, row.max_attempts - row.attempts);
}

// --- devices ---------------------------------------------------------------------

export interface DeviceState {
  known: boolean; // this browser is already one of the teacher's devices
  activeDevices: number;
  removalsThisMonth: number;
}

export type DeviceDecision =
  | { ok: true; add: boolean }
  // Full: remove one first (shown on the sign-in screen), if changes are left.
  | { ok: false; reason: "device_limit"; canRemove: boolean };

export function deviceDecision(s: DeviceState): DeviceDecision {
  if (s.known) return { ok: true, add: false };
  if (s.activeDevices < MAX_DEVICES) return { ok: true, add: true };
  return { ok: false, reason: "device_limit", canRemove: s.removalsThisMonth < DEVICE_CHANGES_PER_MONTH };
}

// Removing a device is a "device change"; 2 a month (the calendar month, UTC).
export function canRemoveDevice(removalsThisMonth: number): boolean {
  return removalsThisMonth < DEVICE_CHANGES_PER_MONTH;
}

export function monthStartUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function sessionExpiry(remember: boolean, now: Date = new Date()): Date {
  return new Date(now.getTime() + (remember ? REMEMBER_MS : SESSION_MS));
}

// "Chrome on Mac", "Safari on iPad"… from the User-Agent.
export function deviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Browser";
  const os = /iPad/.test(ua)
    ? "iPad"
    : /iPhone/.test(ua)
      ? "iPhone"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /CrOS/.test(ua)
            ? "Chromebook"
            : /Mac OS X|Macintosh/.test(ua)
              ? "Mac"
              : /Linux/.test(ua)
                ? "Linux"
                : "a device";
  return `${browser} on ${os}`;
}

// --- admin: unusual patterns (flags only, never automatic bans) -----------------

export interface ActivityForFlags {
  signIns: { at: string; country: string | null; city: string | null }[];
  badCodesLast24h: number;
  deviceRemovalsThisMonth: number;
  deviceLimitHitsLast30d: number;
  sessionsReplacedLast7d: number;
}

export function unusualFlags(a: ActivityForFlags, now: Date = new Date()): string[] {
  const flags: string[] = [];
  const within = (ms: number) => a.signIns.filter((s) => now.getTime() - new Date(s.at).getTime() <= ms);
  const countries = (list: { country: string | null }[]) => new Set(list.map((s) => s.country).filter(Boolean));

  const day = countries(within(86_400_000));
  if (day.size >= 2) flags.push(`Signed in from ${day.size} countries in 24 hours (${[...day].join(", ")})`);
  const fortnight = countries(within(14 * 86_400_000));
  if (fortnight.size >= 3) flags.push(`Signed in from ${fortnight.size} countries in 14 days`);
  const cities = new Set(within(7 * 86_400_000).map((s) => s.city).filter(Boolean));
  if (cities.size >= 4) flags.push(`Signed in from ${cities.size} cities in 7 days`);
  if (a.sessionsReplacedLast7d >= 10) flags.push(`Sessions pushed out ${a.sessionsReplacedLast7d} times in 7 days (sharing?)`);
  if (a.deviceRemovalsThisMonth >= DEVICE_CHANGES_PER_MONTH) flags.push("Used both device changes this month");
  if (a.deviceLimitHitsLast30d >= 3) flags.push(`Hit the 3-device limit ${a.deviceLimitHitsLast30d} times in 30 days`);
  if (a.badCodesLast24h >= 10) flags.push(`${a.badCodesLast24h} wrong codes in 24 hours`);
  return flags;
}

// --- phone numbers ---------------------------------------------------------------

// The national number typed after the country code → E.164 ("+971501234567").
// A leading 0 (trunk prefix) is dropped. Null if it can't be a phone number.
export function toE164(dialCode: string, national: string): string | null {
  const cc = dialCode.replace(/\D/g, "");
  let n = national.replace(/[\s().-]/g, "");
  if (n.startsWith("+")) {
    const digits = n.slice(1).replace(/\D/g, "");
    return /^[1-9]\d{6,14}$/.test(digits) ? `+${digits}` : null;
  }
  n = n.replace(/\D/g, "").replace(/^0+/, "");
  const full = `${cc}${n}`;
  if (!cc || n.length < 4 || !/^[1-9]\d{6,14}$/.test(full)) return null;
  return `+${full}`;
}
