import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/guard";

const imageUrlSchema = z.string().url().refine((value) => value.startsWith("https://"));
const updateSchema = z.object({
  slug: z.string().min(2).max(150),
  name: z.string().min(2).max(200),
  brand: z.string().min(1).max(100),
  category_id: z.string().uuid(),
  description: z.string().max(4000),
  full_description: z.string().max(8000),
  price: z.number().nonnegative(),
  original_price: z.number().nonnegative(),
  rating: z.number().min(0).max(5),
  review_count: z.number().int().nonnegative(),
  stock: z.number().int().nonnegative(),
  image_url: imageUrlSchema.nullable(),
  sizes: z.array(z.string()),
  colors: z.array(z.string()),
  is_active: z.boolean(),
}).refine((value) => value.original_price >= value.price);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const { id } = await params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product details." }, { status: 400 });
  const { data, error } = await session.supabase.from("products").update(parsed.data).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ product: data });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const { id } = await params;
  const { error } = await session.supabase.from("products").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true });
}
