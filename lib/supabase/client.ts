import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// "Remember this device for 30 days" (lib/auth/client.ts): remembered
// sign-ins keep the session in localStorage; the others in sessionStorage,
// so closing the browser signs the teacher out. The server ends the session
// after 30 days or 12 hours either way (public.teacher_sessions).
export const REMEMBER_KEY = "ritmo_remember";

function sessionStore(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === "0" ? window.sessionStorage : window.localStorage;
  } catch {
    return undefined;
  }
}

export function createBrowserSupabaseClient() {
  const storage = sessionStore();
  return createClient(supabaseUrl, supabaseAnonKey, storage ? { auth: { storage } } : undefined);
}
