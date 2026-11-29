// The fetch the server's Supabase client uses: every request goes to the
// database, never to a cache.
//
// Next.js de-duplicates identical GET requests made during one server
// render (request memoization, next/dist/server/lib/dedupe-fetch.js) and can
// also cache them (the data cache). For database reads that is wrong: a
// page that reads a row, writes it and reads it again in the same render
// would get the first, stale answer back. That was the Note Reading "This
// game isn't available yet" bug: the first open of a homework creates the
// student's question set (lib/gameQuestions.ts) and the read-back after the
// write returned the earlier empty read.
//
// Next's documented opt-out for memoization is passing a `signal`, so each
// request gets its own AbortController signal (unless the caller passed
// one), plus cache: "no-store" for the data cache. The global fetch is looked
// up at call time, so Next's patched fetch (or a test's stand-in) is used.
// No server-only import, so scripts/check-server-fetch.ts can test it.

export function uncachedFetch(base?: typeof fetch): typeof fetch {
  return (input, init) =>
    (base ?? globalThis.fetch)(input, {
      ...init,
      cache: "no-store",
      signal: init?.signal ?? new AbortController().signal,
    });
}
