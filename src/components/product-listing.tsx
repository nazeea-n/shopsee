"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { ProductGridSkeleton } from "@/components/product-skeleton";
import { useCatalogStore } from "@/components/store-provider";
import { getProductOptions } from "@/lib/product-options";

type Props = { initialQuery: string; initialCategory: string; initialSort: string };

export function ProductListing({ initialQuery, initialCategory, initialSort }: Props) {
  const router = useRouter();
  const { products, categories, catalogReady, catalogError, catalogNotice } = useCatalogStore();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [brand, setBrand] = useState("");
  const [minimum, setMinimum] = useState("");
  const [maximum, setMaximum] = useState("");
  const [rating, setRating] = useState(0);
  const [availability, setAvailability] = useState(false);
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [sort, setSort] = useState(initialSort || "featured");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
    setCategory(initialCategory);
    setSort(initialSort || "featured");
    setSize("");
    setColor("");
  }, [initialQuery, initialCategory, initialSort]);

  const brands = useMemo(() => [...new Set(products.map((product) => product.brand))].sort(), [products]);
  const baseFilteredProducts = useMemo(() => products.filter((product) =>
      (!query || `${product.name} ${product.brand}`.toLowerCase().includes(query.toLowerCase())) &&
      (!category || product.category === category) &&
      (!brand || product.brand === brand) &&
      (!minimum || product.price >= Number(minimum)) &&
      (!maximum || product.price <= Number(maximum)) &&
      (!rating || product.rating >= rating) &&
      (!availability || product.stock > 0),
    ), [products, query, category, brand, minimum, maximum, rating, availability]);
  const sizes = useMemo(() => [...new Set(baseFilteredProducts.flatMap((product) => getProductOptions(product).sizes))].sort(),
    [baseFilteredProducts]);
  const colors = useMemo(() => [...new Set(baseFilteredProducts.flatMap((product) => getProductOptions(product).colors))].sort(),
    [baseFilteredProducts]);
  useEffect(() => {
    if (size && !sizes.includes(size)) setSize("");
    if (color && !colors.includes(color)) setColor("");
  }, [size, color, sizes, colors]);
  const visibleProducts = useMemo(() => {
    const filtered = baseFilteredProducts.filter((product) =>
      (!size || getProductOptions(product).sizes.includes(size)) &&
      (!color || getProductOptions(product).colors.includes(color)),
    );
    if (sort === "price-asc") return filtered.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") return filtered.sort((a, b) => b.price - a.price);
    if (sort === "newest") return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === "rating") return filtered.sort((a, b) => b.rating - a.rating);
    if (sort === "discount") return filtered.sort((a, b) => (1 - b.price / b.originalPrice) - (1 - a.price / a.originalPrice));
    return filtered;
  }, [baseFilteredProducts, size, color, sort]);
  const activeFilterCount = [
    query,
    category,
    brand,
    minimum,
    maximum,
    rating > 0,
    availability,
    size,
    color,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setQuery(""); setCategory(""); setBrand(""); setMinimum(""); setMaximum(""); setRating(0);
    setAvailability(false); setSize(""); setColor(""); setSort("featured");
    router.replace("/products");
  };

  return <div className="listing-layout">
    <aside className={`filters${filtersOpen ? " filters-open" : ""}`}>
      <button type="button" className="filter-mobile-trigger" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
        <span><SlidersHorizontal size={17} aria-hidden="true" />Filters{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      <div className="filter-content">
        {catalogNotice && <p className="site-message" role="status">{catalogNotice}</p>}
        <div className="filter-head"><strong>Filters</strong><button onClick={clearFilters}>Clear all</button></div>
        <div className="filter-group"><h3>Search</h3><input className="filter-search" aria-label="Search by name or brand" placeholder="Product or brand" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="filter-group"><h3>Category</h3>
          {categories.map((item) => <label className="filter-option" key={item}><input type="radio" name="category" checked={category === item} onChange={() => { setCategory(category === item ? "" : item); setSize(""); setColor(""); }} />{item}</label>)}
        </div>
        <div className="filter-group"><h3>Brand</h3><select className="filter-select" aria-label="Filter by brand" value={brand} onChange={(event) => setBrand(event.target.value)}><option value="">All brands</option>{brands.map((name) => <option key={name}>{name}</option>)}</select></div>
        <div className="filter-group"><h3>Price range (₹)</h3><div className="filter-row"><input type="number" min="0" placeholder="Min" value={minimum} onChange={(event) => setMinimum(event.target.value)} /><input type="number" min="0" placeholder="Max" value={maximum} onChange={(event) => setMaximum(event.target.value)} /></div></div>
        <div className="filter-group"><h3>Customer rating</h3>{[4, 3, 2].map((value) => <label className="filter-option" key={value}><input type="radio" name="rating" checked={rating === value} onChange={() => setRating(rating === value ? 0 : value)} />{value}+ stars</label>)}</div>
        <div className="filter-group"><h3>Availability</h3><label className="filter-option"><input type="checkbox" checked={availability} onChange={(event) => setAvailability(event.target.checked)} />In stock only</label></div>
        {sizes.length > 0 && <div className="filter-group"><h3>Size</h3><select className="filter-select" aria-label="Filter by size" value={size} onChange={(event) => setSize(event.target.value)}><option value="">All sizes</option>{sizes.map((item) => <option key={item}>{item}</option>)}</select></div>}
        {colors.length > 0 && <div className="filter-group"><h3>Colour</h3><select className="filter-select" aria-label="Filter by colour" value={color} onChange={(event) => setColor(event.target.value)}><option value="">All colours</option>{colors.map((item) => <option key={item}>{item}</option>)}</select></div>}
      </div>
    </aside>
    <div>
      <div className="listing-tools"><span aria-live="polite">{catalogReady ? `${visibleProducts.length} thoughtfully found` : "Loading products…"}</span><select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="newest">Newest</option><option value="rating">Highest rated</option><option value="discount">Biggest discount</option></select></div>
      <div className="product-grid listing-grid" aria-busy={!catalogReady}>{!catalogReady ? <ProductGridSkeleton count={6} /> : visibleProducts.length > 0 ? visibleProducts.map((product, index) => <ProductCard key={product.id} product={product} priority={index === 0} />) : catalogError ? <div className="empty-state" role="alert"><h2>Catalogue unavailable</h2><p>{catalogError}</p></div> : <div className="empty-state"><h2>No matches just yet</h2><p>Try adjusting your filters to find your something.</p><button className="button-outline" onClick={clearFilters}>Clear all filters</button></div>}</div>
    </div>
  </div>;
}
