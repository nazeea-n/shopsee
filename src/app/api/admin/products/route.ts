import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/guard";

const imageUrlSchema = z.string().url().refine((value) => value.startsWith("https://"));
const productSchema = z.object({
  id: z.string().min(2).max(100),
  slug: z.string().min(2).max(150),
  name: z.string().min(2).max(200),
  brand: z.string().min(1).max(100),
  category_id: z.string().uuid(),
  description: z.string().max(4000).default(""),
  full_description: z.string().max(8000).default(""),
  price: z.number().nonnegative(),
  original_price: z.number().nonnegative(),
  rating: z.number().min(0).max(5).default(0),
  review_count: z.number().int().nonnegative().default(0),
  stock: z.number().int().nonnegative(),
  image_url: imageUrlSchema.nullable().optional(),
  sizes: z.array(z.string().max(30)).default([]),
  colors: z.array(z.string().max(50)).default([]),
  is_active: z.boolean().default(true),
}).refine((value) => value.original_price >= value.price, { message: "Original price must be greater than or equal to sale price." });

export async function GET() {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const [productsResult, categoriesResult] = await Promise.all([
    session.supabase.from("products").select("*").order("created_at", { ascending: false }),
    session.supabase.from("categories").select("*").order("name"),
  ]);
  if (productsResult.error || categoriesResult.error) return NextResponse.json({ error: "Could not load admin catalogue." }, { status: 500 });
  return NextResponse.json({ products: productsResult.data, categories: categoriesResult.data });
}

export async function POST(request: Request) {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const parsed = productSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product." }, { status: 400 });
  const { data, error } = await session.supabase.from("products").insert(parsed.data).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ product: data }, { status: 201 });
}
