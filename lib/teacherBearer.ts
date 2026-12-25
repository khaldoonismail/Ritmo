import "server-only";
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

// The signed-in teacher behind a request from a page that isn't part of the
// React app (Class Mode, public/class-mode.html): it sends the Supabase
// access token this site keeps in the browser as "Authorization: Bearer".
// Checked with Supabase Auth, then matched to the teachers row. Null when
// missing, expired or not a teacher.
export async function teacherFromBearer(admin: SupabaseClient, req: NextRequest): Promise<{ id: string } | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 4096) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: teacher } = await admin.from("teachers").select("id").eq("auth_user_id", data.user.id).maybeSingle();
  return teacher ? { id: teacher.id } : null;
}
