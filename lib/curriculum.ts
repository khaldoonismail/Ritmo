// Curriculum and year groups: which games suit which year, and at which
// level. The table itself is public/data/curriculum.json, so the teacher
// pages here and the standalone Class Mode and Little Ritmo pages (which
// fetch it) read the same file. Check edits with npm run check:curriculum.

import data from "@/public/data/curriculum.json";

export type CurriculumId = "british" | "american" | "ib";

export interface Curriculum {
  id: CurriculumId;
  name: string;
  blurb: string;
  ready: boolean;
}

export interface YearGroup {
  id: string;
  name: string;
  ages: string;
}

export interface YearBand {
  years: string[];
  note: string;
  level: number;
  rounds?: number;
  littleRitmo: string[];
  classMode: string[];
  student: string[];
}

export const CURRICULA = data.curricula as Curriculum[];
export const YEARS = data.years as Partial<Record<CurriculumId, YearGroup[]>>;
export const BANDS = data.bands as Partial<Record<CurriculumId, YearBand[]>>;

// Every year group id the database accepts (classes.year_group).
export const YEAR_IDS = ["FS1", "FS2", "Y1", "Y2", "Y3", "Y4", "Y5", "Y6"] as const;

export function bandFor(curriculum: string | null | undefined, year: string | null | undefined): YearBand | null {
  if (!curriculum || !year) return null;
  return BANDS[curriculum as CurriculumId]?.find((b) => b.years.includes(year)) ?? null;
}

export function yearName(curriculum: string | null | undefined, year: string | null | undefined): string | null {
  if (!curriculum || !year) return null;
  return YEARS[curriculum as CurriculumId]?.find((y) => y.id === year)?.name ?? null;
}

// "British · Year 3"
export function stageLabel(curriculum: string | null | undefined, year: string | null | undefined): string | null {
  const c = CURRICULA.find((x) => x.id === curriculum);
  const y = yearName(curriculum, year);
  return c && y ? `${c.name} · ${y}` : null;
}

export const isEarlyYears = (year: string | null | undefined) => year === "FS1" || year === "FS2";

// Where the teacher's choice is kept in the browser when no class is picked
// (shared with Class Mode and Little Ritmo, which use the same key).
export const STAGE_KEY = "ritmoStage";
