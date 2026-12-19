import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/guard";

export async function GET() {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const [orders, productsCount, customersCount] = await Promise.all([
    session.supabase.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }),
    session.supabase.from("products").select("id", { count: "exact", head: true }),
    session.supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "customer"),
  ]);
  if (orders.error || productsCount.error || customersCount.error) return NextResponse.json({ error: "Could not load the admin dashboard." }, { status: 500 });
  return NextResponse.json({
    orders: orders.data,
    stats: {
      orders: orders.data.length,
      products: productsCount.count ?? 0,
      customers: customersCount.count ?? 0,
      revenue: orders.data.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + Number(order.total_amount), 0),
    },
  });
}

const statusSchema = z.object({ status: z.enum(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]) });

export async function PATCH(request: Request) {
  const session = await requireAdmin();
  if ("response" in session) return session.response;
  const bodySchema = z.object({ order_id: z.string().uuid(), status: statusSchema.shape.status });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
  const { error } = await session.supabase.from("orders").update({ status: parsed.data.status }).eq("id", parsed.data.order_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true });
}
