import { z } from "zod";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/guard";
import { getVariantLinesError } from "@/lib/product-options";

const itemSchema = z.object({
  product_id: z.string().min(1).max(100),
  quantity: z.number().int().min(1).max(20),
  size: z.string().max(30).optional(),
  color: z.string().max(50).optional(),
});
const cartSchema = z.object({ items: z.array(itemSchema).max(50) });

export async function GET() {
  const session = await requireUser();
  if ("response" in session) return session.response;
  const { data, error } = await session.supabase
    .from("cart_items")
    .select("product_id,quantity,size,color")
    .eq("user_id", session.user.id);
  if (error) {
    console.error("Could not load the account cart:", error.message);
    return NextResponse.json({ error: "Could not load your saved bag." }, { status: 500 });
  }
  const response = NextResponse.json({ items: data });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function PUT(request: Request) {
  const session = await requireUser();
  if ("response" in session) return session.response;
  const parsed = cartSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Your bag contains invalid items." }, { status: 400 });
  }
  const items = parsed.data.items.map((item) => ({
    ...item,
    size: item.size?.trim() || undefined,
    color: item.color?.trim() || undefined,
  }));
  const productIds = [...new Set(items.map((item) => item.product_id))];
  const { data: products, error: productError } = productIds.length
    ? await session.supabase
      .from("products")
      .select("id,name,sizes,colors")
      .in("id", productIds)
      .eq("is_active", true)
    : { data: [], error: null };
  if (productError) {
    console.error("Could not validate cart product options:", productError.message);
    return NextResponse.json({ error: "Could not verify product options. Refresh your bag and try again." }, { status: 500 });
  }
  const optionError = getVariantLinesError(products, items);
  if (optionError) return NextResponse.json({ error: optionError }, { status: 400 });
  const { error } = await session.supabase.rpc("replace_cart", {
    p_items: items,
  });
  if (error) {
    console.error("Could not save the account cart:", error.message);
    return NextResponse.json(
      { error: "Some items are unavailable or exceed current stock. Refresh your bag and try again." },
      { status: 400 },
    );
  }
  return NextResponse.json({ success: true });
}
