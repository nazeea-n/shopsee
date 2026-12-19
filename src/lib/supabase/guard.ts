import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function requireUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: NextResponse.json({ error: "You must be signed in." }, { status: 401 }) };
  return { supabase, user };
}

export async function requireAdmin() {
  const session = await requireUser();
  if ("response" in session) return session;
  if (!session.user.email_confirmed_at) {
    return { response: NextResponse.json({ error: "Verify your email address before administrator access." }, { status: 403 }) };
  }
  const { data: profile, error } = await session.supabase.from("profiles").select("role").eq("id", session.user.id).single();
  if (error || profile?.role !== "admin") {
    return { response: NextResponse.json({ error: "Administrator access is required." }, { status: 403 }) };
  }
  return session;
}
