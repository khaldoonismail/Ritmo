import "server-only";
import { createClient } from "@supabase/supabase-js";
import { uncachedFetch } from "@/lib/supabase/uncachedFetch";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Server-only client authenticated with the service role key. This bypasses
// Row Level Security entirely, so it must never be imported from a "use
// client" component and must never leak its key to the browser.
//
// Its requests always go to the database (lib/supabase/uncachedFetch.ts): a
// read after a write in the same server render must see the write.
export function createAdminSupabaseClient() {
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: uncachedFetch() },
  });
}
