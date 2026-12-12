// Checks for plans, the trial and sign-in rules that don't need a database
// (the database's own rules: scripts/check-plans-db.sh; the live API flow:
// scripts/check-auth-api.ts). Run: npm run check:plans
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import {
  FREE_PLAN,
  FULL_PLAN,
  daysLeft,
  isLevelLocked,
  limitFromError,
  settingsAreEasy,
  trialStage,
  UNLOCK_TEXT,
} from "../lib/plans";
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  DEVICE_CHANGES_PER_MONTH,
  MAX_DEVICES,
  RESEND_AFTER_MS,
  SENDS_PER_EMAIL_PER_HOUR,
  SENDS_PER_IP_PER_HOUR,
  canRemoveDevice,
  canSendCode,
  checkCode,
  attemptsLeft,
  deviceDecision,
  deviceLabel,
  isEmail,
  monthStartUtc,
  normalizeEmail,
  sessionExpiry,
  toE164,
  unusualFlags,
} from "../lib/auth/rules";
import { codeEmail, trialReminderEmail } from "../lib/auth/email";
import { COUNTRIES, DEFAULT_COUNTRY } from "../lib/countries";

let failures = 0;
let passes = 0;
function ok(cond: unknown, label: string) {
  if (cond) {
    passes++;
    console.log(`ok - ${label}`);
  } else {
    failures++;
    console.log(`FAIL - ${label}`);
  }
}

const NOW = new Date("2026-12-12T10:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const inMs = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

console.log("--- plans");
ok(FREE_PLAN.max_classes === 1 && FREE_PLAN.max_students_per_class === 30 && FREE_PLAN.monthly_assignments === 3, "Free: 1 class, 30 students, 3 assignments a month");
ok(FREE_PLAN.max_team_players === 10 && FREE_PLAN.max_my_games === 2 && !FREE_PLAN.class_mode && !FREE_PLAN.detailed_results, "Free: 10 Team Battle players, 2 own games, no Class mode, score only");
ok(FULL_PLAN.all_levels && FULL_PLAN.max_classes === null && FULL_PLAN.monthly_assignments === null, "Full: everything open");
ok(!isLevelLocked(FREE_PLAN, "easy") && isLevelLocked(FREE_PLAN, "medium") && isLevelLocked(FREE_PLAN, "hard"), "Free: Easy open, Medium/Hard locked");
ok(isLevelLocked(FREE_PLAN, "custom"), "Free: Rhythm Jump's Custom rhythms locked");
ok(!isLevelLocked(FULL_PLAN, "hard"), "Full: Hard open");
ok(!isLevelLocked(null, "hard"), "while the plan loads nothing shows locked (the server still checks)");
ok(settingsAreEasy(null) && settingsAreEasy({ level: "easy" }) && !settingsAreEasy({ level: "hard" }) && !settingsAreEasy({ rhythms: "custom" }), "assignment settings: Easy or not (same rule as the database)");

console.log("--- trial countdown and expiry");
ok(daysLeft(inMs(7 * D), NOW) === 7, "just signed up: 7 days left");
ok(daysLeft(inMs(6 * D + 2 * H), NOW) === 7, "6 days 2 hours: still shows 7 (a part day counts)");
ok(daysLeft(inMs(36 * H), NOW) === 2, "36 hours: 2 days left");
ok(daysLeft(inMs(5 * H), NOW) === 1, "5 hours: 1 day left");
ok(daysLeft(inMs(-1000), NOW) === 0, "ended: 0 days");
ok(trialStage({ source: "trial", trialEndsAt: inMs(5 * D) }, NOW) === "running", "trial running");
ok(trialStage({ source: "trial", trialEndsAt: inMs(2 * D) }, NOW) === "ending_2_days", "reminder 2 days before");
ok(trialStage({ source: "trial", trialEndsAt: inMs(20 * H) }, NOW) === "ending_1_day", "reminder 1 day before");
ok(trialStage({ source: null, trialEndsAt: inMs(-D) }, NOW) === "ended", "trial over: ended (phone asked again)");
ok(trialStage({ source: "admin", trialEndsAt: inMs(D) }, NOW) === "none", "Full from an admin grant: no trial reminder");
ok(trialStage({ source: "legacy", trialEndsAt: null }, NOW) === "none", "existing teacher: no trial");

console.log("--- the unlock card");
ok(limitFromError({ message: "RITMO_LIMIT:classes" }) === "classes", "database limit error → the classes card");
ok(limitFromError("RITMO_LIMIT:team_players") === "team_players", "team players card");
ok(limitFromError({ message: "duplicate key" }) === null, "other errors stay errors");
ok(Object.values(UNLOCK_TEXT).every((t) => !/error|denied|forbidden|not allowed/i.test(t.title + t.body)), "every unlock card is kind (no error words)");

console.log("--- email codes");
const fresh = { lastSentAt: null, sentToEmailLastHour: 0, sentFromIpLastHour: 0 };
ok(canSendCode(fresh, NOW).ok, "first code: sent");
const w = canSendCode({ ...fresh, lastSentAt: ago(30_000) }, NOW);
ok(!w.ok && w.reason === "wait" && Math.round(w.retryInMs / 1000) === 30, "resend after 60 s: at 30 s, wait 30 s more");
ok(canSendCode({ ...fresh, lastSentAt: ago(RESEND_AFTER_MS) }, NOW).ok, "at 60 s a new code can be sent");
ok(!canSendCode({ ...fresh, sentToEmailLastHour: SENDS_PER_EMAIL_PER_HOUR }, NOW).ok && SENDS_PER_EMAIL_PER_HOUR === 5, "rate limit: 5 codes an hour per email");
ok(!canSendCode({ ...fresh, sentFromIpLastHour: SENDS_PER_IP_PER_HOUR }, NOW).ok && SENDS_PER_IP_PER_HOUR === 20, "rate limit: 20 codes an hour per IP");
const row = (o: Partial<{ expires_at: string; attempts: number; max_attempts: number; consumed_at: string | null }> = {}) => ({
  expires_at: inMs(CODE_TTL_MS),
  attempts: 0,
  max_attempts: CODE_MAX_ATTEMPTS,
  consumed_at: null,
  ...o,
});
ok(CODE_TTL_MS === 10 * 60_000 && CODE_MAX_ATTEMPTS === 5, "codes last 10 minutes, 5 tries");
ok(checkCode(row(), true, NOW) === "ok", "right code: in");
ok(checkCode(row(), false, NOW) === "wrong", "wrong code: wrong");
ok(checkCode(row({ expires_at: inMs(-1) }), true, NOW) === "expired", "right code after 10 minutes: expired");
ok(checkCode(row({ attempts: 5 }), true, NOW) === "too_many_attempts", "after 5 wrong tries even the right code fails");
ok(attemptsLeft(row({ attempts: 4 })) === 1, "4 wrong tries: 1 left");
ok(checkCode(row({ consumed_at: NOW.toISOString() }), true, NOW) === "used", "a code works once");
ok(checkCode(null, true, NOW) === "none", "no code asked for");
ok(normalizeEmail("  Teacher@School.AE ") === "teacher@school.ae" && isEmail("a@b.co") && !isEmail("not an email"), "emails are trimmed, lower-cased and checked");

console.log("--- devices and sessions");
ok(MAX_DEVICES === 3 && DEVICE_CHANGES_PER_MONTH === 2, "3 devices, 2 changes a month");
ok(deviceDecision({ known: true, activeDevices: 3, removalsThisMonth: 2 }).ok, "a known device always signs in");
const add = deviceDecision({ known: false, activeDevices: 2, removalsThisMonth: 0 });
ok(add.ok && add.add, "a 3rd device is added");
const full = deviceDecision({ known: false, activeDevices: 3, removalsThisMonth: 0 });
ok(!full.ok && full.reason === "device_limit" && full.canRemove, "a 4th device: remove one first");
const stuck = deviceDecision({ known: false, activeDevices: 3, removalsThisMonth: 2 });
ok(!stuck.ok && !stuck.canRemove, "a 4th device after 2 changes this month: contact us");
ok(canRemoveDevice(1) && !canRemoveDevice(2), "removing a device is a change (2 a month)");
ok(monthStartUtc(new Date("2026-12-31T23:00:00Z")).toISOString() === "2026-12-01T00:00:00.000Z", "changes count per calendar month");
ok(sessionExpiry(true, NOW).getTime() - NOW.getTime() === 30 * D, "remember this device: 30 days");
ok(sessionExpiry(false, NOW).getTime() - NOW.getTime() === 12 * H, "not remembered: 12 hours (and ends with the browser)");
ok(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36") === "Chrome on Mac", "device label: Chrome on Mac");
ok(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1") === "Safari on iPhone", "device label: Safari on iPhone");

console.log("--- admin flags (no bans)");
const quiet = unusualFlags({ signIns: [{ at: ago(H).toISOString(), country: "AE", city: "Dubai" }], badCodesLast24h: 0, deviceRemovalsThisMonth: 0, deviceLimitHitsLast30d: 0, sessionsReplacedLast7d: 1 }, NOW);
ok(quiet.length === 0, "an ordinary teacher has no flags");
const busy = unusualFlags(
  {
    signIns: [
      { at: ago(H).toISOString(), country: "AE", city: "Dubai" },
      { at: ago(3 * H).toISOString(), country: "EG", city: "Cairo" },
      { at: ago(3 * D).toISOString(), country: "GB", city: "London" },
      { at: ago(4 * D).toISOString(), country: "AE", city: "Sharjah" },
    ],
    badCodesLast24h: 12,
    deviceRemovalsThisMonth: 2,
    deviceLimitHitsLast30d: 3,
    sessionsReplacedLast7d: 14,
  },
  NOW
);
ok(busy.some((f) => f.includes("2 countries in 24 hours")), "flag: two countries in a day");
ok(busy.some((f) => f.includes("3 countries in 14 days")), "flag: three countries in two weeks");
ok(busy.some((f) => f.includes("4 cities")), "flag: four cities in a week");
ok(busy.some((f) => f.includes("pushed out 14 times")), "flag: sessions pushed out often (sharing?)");
ok(busy.some((f) => f.includes("device changes")) && busy.some((f) => f.includes("3-device limit")) && busy.some((f) => f.includes("wrong codes")), "flags: device changes, device limit, wrong codes");

console.log("--- phone numbers");
ok(toE164("971", "050 123 4567") === "+971501234567", "UAE number with a leading 0 → +971501234567");
ok(toE164("966", "5 1234 5678") === "+966512345678", "Saudi number");
ok(toE164("971", "+44 20 7946 0958") === "+442079460958", "a number typed with its own + code is kept");
ok(toE164("971", "12") === null && toE164("971", "abc") === null, "too short or not a number: refused");
ok(COUNTRIES[0].code === DEFAULT_COUNTRY && DEFAULT_COUNTRY === "AE" && COUNTRIES[0].dial === "971", "the country picker starts at the UAE (+971)");
ok(new Set(COUNTRIES.map((c) => c.code)).size === COUNTRIES.length, "each country once");
ok(!COUNTRIES.some((c) => c.code === "IL"), "content rule respected in the country list");

console.log("--- the code email");
const mail = codeEmail("sign_in", "482913");
ok(mail.text.includes("482 913") && mail.html.includes("482 913"), "the code is in the email");
ok(mail.subject.includes("Ritmo Academy") && mail.html.includes("Ritmo Academy") && mail.html.includes("ريتمو أكاديمي"), "branded Ritmo Academy, English and Arabic");
ok(mail.html.includes('dir="rtl"') && mail.text.includes("10 minutes") && mail.text.includes("10 دقائق"), "Arabic right-to-left; 10 minutes in both languages");
ok(!trialReminderEmail(2, "<b>x</b>", "https://x").html.includes("<b>x</b>"), "reminder email escapes the teacher's name");

console.log("--- every level picker and Class mode follow the plan");
const root = join(__dirname, "..");
const gamesDir = join(root, "app/games");
for (const name of readdirSync(gamesDir)) {
  const page = join(gamesDir, name, "page.tsx");
  if (!existsSync(page)) continue;
  const src = readFileSync(page, "utf8");
  if (src.includes('aria-label="Level"')) ok(src.includes("useLevelGate") && src.includes("gate.choose("), `${name}: set-up level list is gated`);
  if (src.includes('key: "class"')) ok(src.includes("classLocked") && src.includes('gate.unlock("class_mode")'), `${name}: Class mode is Full only`);
}
const chip = readFileSync(join(root, "components/LevelChip.tsx"), "utf8");
ok(chip.includes("usePlan") && chip.includes("FullBadge") && chip.includes('kind: "unlock"'), "the in-game level chip shows 🔒 Full version and the unlock card");
const nr = readFileSync(join(root, "components/NoteReadingSettings.tsx"), "utf8");
ok(nr.includes("useLevelGate"), "Note Reading / Note Runner / Team Battle settings are gated");
const assign = readFileSync(join(root, "components/teacher/SharedGameAssign.tsx"), "utf8");
ok(assign.includes("useLevelGate"), "the assign panel's levels are gated");
for (const f of ["app/student/game/[assignmentId]/page.tsx", "app/api/student/runs/start/route.ts", "app/api/student/submit-game/route.ts"]) {
  ok(readFileSync(join(root, f), "utf8").includes("assignmentPlayable"), `${f}: students get their teacher's plan`);
}

const authParts = readFileSync(join(root, "components/auth/AuthParts.tsx"), "utf8");
ok(/REMEMBER_BY_DEFAULT = true/.test(authParts) && authParts.includes("Untick on a shared school computer"), "remember this device: ticked by default, with the shared-computer hint");
for (const f of ["app/accounts/login/page.tsx", "app/accounts/signup/page.tsx"]) {
  ok(readFileSync(join(root, f), "utf8").includes("useState(REMEMBER_BY_DEFAULT)"), `${f}: remember starts ticked`);
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures) process.exit(1);
