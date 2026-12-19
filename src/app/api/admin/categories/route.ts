import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/guard";

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).max(100),
  description: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const parsed = categorySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid category name and URL slug." }, { status: 400 });
  const { data, error } = await session.supabase.from("categories").insert(parsed.data).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ category: data }, { status: 201 });
}
