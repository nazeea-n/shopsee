import { z } from "zod";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/guard";

const bodySchema = z.object({ product_id: z.string().min(1).max(100) });

export async function GET() {
  const session = await requireUser();
  if ("response" in session) return session.response;
  const { data, error } = await session.supabase.from("wishlist_items").select("product_id").eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: "Could not load your saved items." }, { status: 500 });
  return NextResponse.json({ productIds: data.map((item) => item.product_id) });
}

export async function POST(request: Request) {
  const session = await requireUser();
  if ("response" in session) return session.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product." }, { status: 400 });
  const { error } = await session.supabase.from("wishlist_items").upsert(
    { user_id: session.user.id, product_id: parsed.data.product_id },
    { onConflict: "user_id,product_id", ignoreDuplicates: true },
  );
  if (error) return NextResponse.json({ error: "Could not save this item." }, { status: 400 });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request) {
  const session = await requireUser();
  if ("response" in session) return session.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product." }, { status: 400 });
  const { error } = await session.supabase.from("wishlist_items").delete()
    .eq("user_id", session.user.id).eq("product_id", parsed.data.product_id);
  if (error) return NextResponse.json({ error: "Could not remove this item." }, { status: 400 });
  return NextResponse.json({ success: true });
}
