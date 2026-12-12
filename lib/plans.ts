// Teacher plans: Free, Full and the 7-day Full trial. Safe for browser and
// server code (no database access here).
//
// The plans and their limits live in the database (public.plans, migration
// 0034_plans_and_trial.sql), which also enforces every limit; this file
// mirrors them for the screens: what to lock, and what to say.

export type PlanId = "free" | "full" | (string & {});

export interface Plan {
  id: PlanId;
  name: string;
  rank: number;
  audience: "teacher" | "parent" | "school";
  all_levels: boolean;
  class_mode: boolean;
  detailed_results: boolean;
  max_classes: number | null;
  max_students_per_class: number | null;
  monthly_assignments: number | null;
  max_team_players: number | null;
  max_my_games: number | null;
}

// What the browser is told about the viewer's plan (/api/plan/me).
export interface PlanInfo {
  // Who it is for: the signed-in teacher, a student (their teacher's plan),
  // or nobody signed in (Free).
  viewer: "teacher" | "student" | "guest";
  plan: Plan;
  // Why the teacher has it: 'trial', 'legacy', 'admin', 'purchase'; null on Free.
  source: string | null;
  endsAt: string | null;
  trialEndsAt: string | null;
  usage: { classes: number; myGames: number; assignmentsThisMonth: number } | null;
}

export const FREE_PLAN: Plan = {
  id: "free",
  name: "Free",
  rank: 0,
  audience: "teacher",
  all_levels: false,
  class_mode: false,
  detailed_results: false,
  max_classes: 1,
  max_students_per_class: 30,
  monthly_assignments: 3,
  max_team_players: 10,
  max_my_games: 2,
};

export const FULL_PLAN: Plan = {
  id: "full",
  name: "Full",
  rank: 100,
  audience: "teacher",
  all_levels: true,
  class_mode: true,
  detailed_results: true,
  max_classes: null,
  max_students_per_class: null,
  monthly_assignments: null,
  max_team_players: null,
  max_my_games: null,
};

export const GUEST_PLAN_INFO: PlanInfo = {
  viewer: "guest",
  plan: FREE_PLAN,
  source: null,
  endsAt: null,
  trialEndsAt: null,
  usage: null,
};

export const TRIAL_DAYS = 7;
export const LEGACY_FULL_UNTIL = "2027-01-31";

// The first level of every game ("easy") is free; the others need all_levels.
export function isLevelLocked(plan: Plan | null | undefined, level: string, firstLevel = "easy"): boolean {
  if (!plan || plan.all_levels) return false;
  return level !== firstLevel;
}

// An assignment's settings (assignments.game_settings): Easy? The database
// has the same rule (public.assignment_settings_are_easy).
export function settingsAreEasy(settings: unknown): boolean {
  if (!settings || typeof settings !== "object") return true;
  const s = settings as Record<string, unknown>;
  const level = s.level ?? s.rhythms ?? "easy";
  return level === "easy";
}

// Whole days left, counting a part day as a day: 6 days 2 hours → 7.
export function daysLeft(endsAt: string | Date | null | undefined, now: Date = new Date()): number {
  if (!endsAt) return 0;
  const ms = new Date(endsAt).getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 86_400_000);
}

export type TrialStage = "none" | "running" | "ending_2_days" | "ending_1_day" | "ended";

// The dashboard's trial banner, and which reminder is due.
export function trialStage(info: Pick<PlanInfo, "source" | "trialEndsAt">, now: Date = new Date()): TrialStage {
  if (!info.trialEndsAt) return "none";
  const left = daysLeft(info.trialEndsAt, now);
  if (left <= 0) return "ended";
  if (info.source !== "trial") return "none"; // has Full another way (legacy, admin)
  if (left <= 1) return "ending_1_day";
  if (left <= 2) return "ending_2_days";
  return "running";
}

// --- the "Unlock with Ritmo Full" card -----------------------------------------

export type LockedFeature =
  | "level"
  | "classes"
  | "students"
  | "assignments"
  | "my_games"
  | "team_players"
  | "class_mode"
  | "detailed_results"
  | "songs";

export const UNLOCK_TEXT: Record<LockedFeature, { title: string; body: string }> = {
  level: {
    title: "Medium and Hard are in Ritmo Full",
    body: "Every game is free at Easy. Ritmo Full opens Medium and Hard in every game, for you and your students.",
  },
  classes: {
    title: "More classes with Ritmo Full",
    body: "The free plan has 1 class. With Ritmo Full you can make as many classes as you teach.",
  },
  students: {
    title: "More students with Ritmo Full",
    body: "The free plan has up to 30 students in a class. Ritmo Full has no limit.",
  },
  assignments: {
    title: "More assignments with Ritmo Full",
    body: "The free plan has 3 new assignments a month (your running ones keep going). Ritmo Full has no limit.",
  },
  my_games: {
    title: "More of your own games with Ritmo Full",
    body: "The free plan keeps 2 of your own games and quizzes. With Ritmo Full you can make as many as you like.",
  },
  team_players: {
    title: "Bigger Team Battles with Ritmo Full",
    body: "The free plan has up to 10 players in a Team Battle. Ritmo Full lets the whole class play.",
  },
  class_mode: {
    title: "Class mode is in Ritmo Full",
    body: "Class mode puts the game on your projector or big screen for the whole class to play together.",
  },
  detailed_results: {
    title: "Detailed results are in Ritmo Full",
    body: "The free plan shows each student's score. Ritmo Full adds reports, accuracy, weekly summaries and exports.",
  },
  songs: {
    title: "More songs and rhythms with Ritmo Full",
    body: "The Easy songs and rhythms are free. Ritmo Full opens every song and rhythm at every level.",
  },
};

// "RITMO_LIMIT:classes" (a database trigger's message) → "classes".
export function limitFromError(error: unknown): LockedFeature | null {
  const message =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  const m = /RITMO_LIMIT:([a-z_]+)/.exec(message);
  if (!m) return null;
  return (m[1] in UNLOCK_TEXT ? m[1] : "level") as LockedFeature;
}

export const CONTACT_URL = process.env.NEXT_PUBLIC_CONTACT_URL || "/contact";
