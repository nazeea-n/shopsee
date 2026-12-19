import { ProductListing } from "@/components/product-listing";
import Link from "next/link";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : "";
  const validCategory = category;
  const query = typeof params.q === "string" ? params.q : "";
  const sort = typeof params.sort === "string" ? params.sort : "featured";
  return <div className="container">
    <div className="page-intro"><p className="breadcrumb"><Link href="/">Home</Link> &nbsp;/&nbsp; Shop all</p><p className="eyebrow">Good finds, all in one place</p><h1>{validCategory || "Shop all"}</h1><p>Thoughtful everyday things, picked with you in mind.</p></div>
    <ProductListing initialQuery={query} initialCategory={validCategory} initialSort={sort} />
  </div>;
}
