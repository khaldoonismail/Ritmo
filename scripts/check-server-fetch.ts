// Checks the fix for the Note Reading "This game isn't available yet" bug
// (first open of a homework): the server's Supabase client must see its own
// writes within one server render.
//
//   npm run check:server-fetch
//
// Runs the real assignmentQuestions (lib/gameQuestions.ts) through a real
// supabase-js client, over a stand-in for Next.js's request memoization that
// follows the rules of next/dist/server/lib/dedupe-fetch.js (GET/HEAD
// requests without a `signal` are answered from memory for the rest of the
// render; a request with a signal opts out), in front of a tiny stand-in for
// the database's REST API. Proves the bug is real without the fix, gone with
// lib/supabase/uncachedFetch.ts, and that the client the app actually uses
// (createAdminSupabaseClient) is built with it.
// Run with --conditions=react-server so lib/gameQuestions.ts's
// "server-only" import loads outside Next.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assignmentQuestions } from "../lib/gameQuestions";
import { NOTE_READING_GENERATOR } from "../lib/noteReading";
import { uncachedFetch } from "../lib/supabase/uncachedFetch";

let failures = 0;
const expect = (ok: boolean, msg: string) => {
  if (!ok) {
    failures++;
    console.error("✗ " + msg);
  } else console.log("✓ " + msg);
};

// --- a stand-in for the REST API: one table, assignment_question_sets ---------------------
function fakeDatabase() {
  const rows: { assignment_id: string; student_id: string; questions: unknown }[] = [];
  const requests: { method: string; cache?: string; signal: boolean }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    requests.push({ method, cache: init?.cache, signal: !!init?.signal });
    if (!url.pathname.endsWith("/rest/v1/assignment_question_sets")) return new Response("not found", { status: 404 });
    if (method === "GET") {
      const a = url.searchParams.get("assignment_id")?.replace(/^eq\./, "");
      const s = url.searchParams.get("student_id")?.replace(/^eq\./, "");
      const found = rows.filter((r) => r.assignment_id === a && r.student_id === s).map((r) => ({ questions: r.questions }));
      return new Response(JSON.stringify(found), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (method === "POST") {
      const body = JSON.parse(String(init?.body));
      for (const r of Array.isArray(body) ? body : [body]) {
        if (!rows.some((x) => x.assignment_id === r.assignment_id && x.student_id === r.student_id)) rows.push(r);
      }
      return new Response(null, { status: 201 });
    }
    return new Response("unsupported", { status: 405 });
  };
  return { rows, requests, fetchImpl };
}

// --- a stand-in for Next's request memoization within one render ---------------------------
function memoizingFetch(base: typeof fetch): typeof fetch {
  const memo = new Map<string, Promise<Response>>();
  return async (input, init) => {
    if (init?.signal) return base(input, init); // the opt-out
    const req = new Request(input as RequestInfo, init);
    if ((req.method !== "GET" && req.method !== "HEAD") || req.keepalive) return base(input, init);
    const key = req.method + " " + req.url + " " + [...req.headers].sort().join("|");
    if (!memo.has(key)) memo.set(key, base(input, init));
    return (await memo.get(key)!).clone();
  };
}

const game = { questions: [], generator: NOTE_READING_GENERATOR };
const opts = (create: boolean) => ({
  assignmentId: "11111111-1111-1111-1111-111111111111",
  studentId: "22222222-2222-2222-2222-222222222222",
  game,
  gameSettings: { clef: "treble", level: "easy", naming: "letters", accidentals: false, count: 10 },
  create,
});
const client = (f: typeof fetch) => createClient("https://example.supabase.co", "test-service-key", { auth: { persistSession: false }, global: { fetch: f } });

async function main() {
  // 1. Without the fix: the first open comes back empty (the bug).
  {
    const db = fakeDatabase();
    const questions = await assignmentQuestions(client(memoizingFetch(db.fetchImpl)), opts(true));
    expect(db.rows.length === 1 && questions.length === 0, `without the fix the bug is reproduced: set created (${db.rows.length}) but the read-back is empty (${questions.length} questions)`);
  }
  // 2. With the fix: the first open gets its 10 questions.
  {
    const db = fakeDatabase();
    const questions = await assignmentQuestions(client(uncachedFetch(memoizingFetch(db.fetchImpl))), opts(true));
    expect(db.rows.length === 1 && questions.length === 10, `with uncachedFetch the first open gets its questions (${questions.length})`);
    expect(db.requests.length > 0 && db.requests.every((r) => r.signal && r.cache === "no-store"), "every request carries its own signal and cache: no-store");
    // Opening it again reads the same set back (no new one made).
    const again = await assignmentQuestions(client(uncachedFetch(memoizingFetch(db.fetchImpl))), opts(true));
    expect(db.rows.length === 1 && JSON.stringify(again) === JSON.stringify(questions), "opening again returns the same saved set");
  }
  // 3. A caller's own signal is kept.
  {
    let seen: AbortSignal | null | undefined;
    const own = new AbortController().signal;
    await uncachedFetch(async (_i, init) => {
      seen = init?.signal;
      return new Response("{}");
    })("https://example.com", { signal: own });
    expect(seen === own, "a signal passed by the caller is kept");
  }
  // 4. The app's server client is built with it.
  const admin = readFileSync("lib/supabase/admin.ts", "utf8");
  expect(/global:\s*{\s*fetch:\s*uncachedFetch\(\)\s*}/.test(admin), "createAdminSupabaseClient uses uncachedFetch");

  if (failures) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\n✓ server fetch: reads after writes in one render see the write");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
