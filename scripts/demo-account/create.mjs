// Creates the demo teacher account on whichever Supabase project .env.local
// points at (the live one), the same way /accounts/signup and the Classes
// page do:
//
//   1. Teacher  — a Supabase Auth user. The on_auth_user_created trigger
//                 adds the public.teachers row. The email is marked as
//                 confirmed, so no confirmation email is sent.
//                 Ritmo has no plans or trial limits (no plan column, no
//                 usage caps), so every teacher already has everything.
//   2. Class    — "Demo Class", join code from lib/joinCode.js.
//   3. Students — a few public.students rows with 4-digit PINs.
//
// The password and PINs are written only to OUT_FILE, OUTSIDE the repo
// (mode 600, folder mode 700). Nothing secret is printed or committed.
//
//   node --env-file=.env.local scripts/demo-account/create.mjs
//
// Undo with scripts/demo-account/cleanup.sql.

import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomJoinCode } from "../../lib/joinCode.js";

const TEACHER_EMAIL = "demo-teacher@ritmoacademy.net";
const TEACHER_NAME = "Demo Teacher";
const CLASS_NAME = "Demo Class";
const STUDENT_NAMES = ["Layla Demo", "Omar Demo", "Sofia Demo", "Yusuf Demo", "Mia Demo"];
const OUT_DIR = join(homedir(), "ritmo-private");
const OUT_FILE = join(OUT_DIR, "demo-teacher-login.txt");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  process.exit(1);
}
if (existsSync(OUT_FILE)) {
  console.error(`${OUT_FILE} already exists — the demo account was probably created already. Run cleanup first.`);
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function fail(message, error) {
  throw new Error(error ? `${message}: ${error.message}` : message);
}

const password = randomBytes(18).toString("base64url") + "-7a";
const pins = [];
while (pins.length < STUDENT_NAMES.length) {
  const pin = String(randomInt(1000, 10000));
  if (!pins.includes(pin)) pins.push(pin);
}

let authUserId = null;

async function main() {
  const { data: created, error: userError } = await supabase.auth.admin.createUser({
    email: TEACHER_EMAIL,
    password,
    email_confirm: true,
    user_metadata: { name: TEACHER_NAME },
  });
  if (userError) fail("Could not create the auth user (does it already exist?)", userError);
  authUserId = created.user.id;

  const { data: teacher, error: teacherError } = await supabase
    .from("teachers")
    .select("*")
    .eq("auth_user_id", authUserId)
    .single();
  if (teacherError) fail("The signup trigger did not create a teachers row", teacherError);

  let classRow = null;
  for (let attempt = 0; attempt < 5 && !classRow; attempt++) {
    const { data, error } = await supabase
      .from("classes")
      .insert({ teacher_id: teacher.id, name: CLASS_NAME, join_code: randomJoinCode() })
      .select("id, join_code")
      .single();
    if (data) classRow = data;
    else if (error.code !== "23505") fail("Could not create the class", error);
  }
  if (!classRow) fail("Could not find a free join code after 5 tries");

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .insert(STUDENT_NAMES.map((name, i) => ({ class_id: classRow.id, name, pin: pins[i] })))
    .select("id, name");
  if (studentsError) fail("Could not create the students", studentsError);

  const pinFor = (name) => pins[STUDENT_NAMES.indexOf(name)];
  const lines = [
    "Ritmo demo teacher account (LIVE site). Delete with scripts/demo-account/cleanup.sql.",
    `Created ${new Date().toISOString()}`,
    "",
    "TEACHER — log in at https://ritmoacademy.net/accounts/login",
    `  Email:    ${TEACHER_EMAIL}`,
    `  Password: ${password}`,
    "",
    "STUDENTS — log in at https://ritmoacademy.net/student/login (name + join code + PIN)",
    `  Class:     ${CLASS_NAME}`,
    `  Join code: ${classRow.join_code}`,
    ...students.map((s) => `  ${s.name.padEnd(12)} PIN ${pinFor(s.name)}`),
    "",
    "IDs (for cleanup / debugging)",
    `  auth user ${authUserId}`,
    `  teacher   ${teacher.id}`,
    `  class     ${classRow.id}`,
    "",
  ];
  mkdirSync(OUT_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(OUT_FILE, lines.join("\n"), { mode: 0o600 });

  console.log("Done. Created:");
  console.log(`  teacher  ${TEACHER_NAME} <${TEACHER_EMAIL}>  (teachers columns: ${Object.keys(teacher).join(", ")})`);
  console.log(`  class    ${CLASS_NAME}`);
  console.log(`  students ${students.map((s) => s.name).join(", ")}`);
  console.log(`Login saved to ${OUT_FILE} (password and PINs are not printed).`);
}

main().catch(async (err) => {
  console.error(`Failed: ${err.message}`);
  // Deleting the auth user cascades to the teacher, class and students.
  if (authUserId) {
    const { error } = await supabase.auth.admin.deleteUser(authUserId);
    console.error(error ? `Rollback FAILED — run cleanup.sql: ${error.message}` : "Rolled back: nothing was left behind.");
  }
  process.exit(1);
});
