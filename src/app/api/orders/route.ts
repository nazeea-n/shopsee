import { z } from "zod";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/guard";
import { getVariantLinesError } from "@/lib/product-options";

const orderSchema = z.object({
  request_id: z.string().uuid(),
  address: z.object({
    recipient_name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(/^[+0-9()\-\s]{8,20}$/),
    line1: z.string().trim().min(5).max(200),
    line2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postal_code: z.string().trim().min(4).max(12),
  }),
  items: z.array(z.object({
    product_id: z.string().min(1).max(100),
    quantity: z.number().int().min(1).max(20),
    size: z.string().max(30).optional(),
    color: z.string().max(50).optional(),
  })).min(1).max(50),
});

export async function POST(request: Request) {
  const session = await requireUser();
  if ("response" in session) return session.response;
  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check your delivery details and cart, then try again." }, { status: 400 });
  const items = parsed.data.items.map((item) => ({
    ...item,
    size: item.size?.trim() || undefined,
    color: item.color?.trim() || undefined,
  }));
  const productIds = [...new Set(items.map((item) => item.product_id))];
  const { data: products, error: productError } = await session.supabase
    .from("products")
    .select("id,name,sizes,colors")
    .in("id", productIds)
    .eq("is_active", true);
  if (productError) {
    console.error("Could not validate order product options:", productError.message);
    return NextResponse.json({ error: "Could not verify product options. Refresh your bag and try again." }, { status: 500 });
  }
  const optionError = getVariantLinesError(products, items);
  if (optionError) return NextResponse.json({ error: optionError }, { status: 400 });

  const { data, error } = await session.supabase.rpc("create_order_once", {
    p_address: parsed.data.address,
    p_items: items,
    p_request_id: parsed.data.request_id,
  });
  if (error) {
    console.error("Order creation failed:", error.message);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ order: data }, { status: 201 });
}
