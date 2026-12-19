import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/guard";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const { id } = await params;
  const { error } = await session.supabase.from("categories").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "This category could not be removed. Products may still use it." }, { status: 400 });
  return NextResponse.json({ success: true });
}
