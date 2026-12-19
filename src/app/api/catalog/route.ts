import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const [productResult, categoryResult] = await Promise.all([
      supabase.from("products")
        .select("id,slug,name,brand,category_id,description,full_description,price,original_price,rating,review_count,stock,image_url,sizes,colors,created_at")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      supabase.from("categories").select("id,name").order("name"),
    ]);
    if (productResult.error || categoryResult.error) {
      console.error("Product catalogue query failed:", productResult.error?.message ?? categoryResult.error?.message);
      return NextResponse.json({ error: "Could not load the product catalogue." }, { status: 500 });
    }
    const categoryNames = new Map(categoryResult.data.map((category) => [category.id, category.name]));
    const liveProducts = productResult.data.map((row) => {
      const category = categoryNames.get(row.category_id);
      if (!category) throw new Error(`Product ${row.id} references an unknown category.`);
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        brand: row.brand,
        category,
        description: row.description,
        fullDescription: row.full_description || row.description,
        price: Number(row.price),
        originalPrice: Number(row.original_price),
        rating: Number(row.rating),
        reviewCount: row.review_count,
        stock: row.stock,
        availability: row.stock > 0 ? "In stock" : "Out of stock",
        image: row.image_url,
        sizes: row.sizes,
        colors: row.colors,
        createdAt: row.created_at,
      };
    });
    const response = NextResponse.json({
      products: liveProducts,
      categories: categoryResult.data.map((category) => category.name),
    });
    response.headers.set("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
    return response;
  } catch (error) {
    console.error("Product catalogue is unavailable:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Product catalogue is unavailable.",
    }, { status: 503 });
  }
}
