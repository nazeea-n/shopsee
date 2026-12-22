"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, BadgeCheck, Headphones, PackageCheck, RefreshCw } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { CategoryGridSkeleton, ProductGridSkeleton } from "@/components/product-skeleton";
import { useCatalogStore } from "@/components/store-provider";
import { discountPercent } from "@/lib/utils";

export default function HomeContent() {
  const { products, categories, catalogReady, catalogError, catalogNotice } = useCatalogStore();
  const categoryTiles = useMemo(() => {
    const imageByCategory = new Map<string, string>();
    for (const product of products) {
      if (product.image && !imageByCategory.has(product.category)) imageByCategory.set(product.category, product.image);
    }
    return categories.map((name) => ({ name, image: imageByCategory.get(name) ?? null }));
  }, [categories, products]);
  const featured = useMemo(() => products.filter((product) => product.stock > 0).sort((a, b) => b.rating - a.rating).slice(0, 4), [products]);
  const bestsellers = useMemo(() => products.filter((product) => product.stock > 0).sort((a, b) => b.reviewCount - a.reviewCount).slice(0, 4), [products]);
  const newArrivals = useMemo(() => [...products].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4), [products]);
  const trending = useMemo(() => [...products].sort((a, b) => b.rating - a.rating).slice(0, 4), [products]);
  const specialOffers = useMemo(() => [...products].sort((a, b) => discountPercent(b.price, b.originalPrice) - discountPercent(a.price, a.originalPrice)).slice(0, 4), [products]);
  const recommended = useMemo(() => products.filter((product) => product.stock > 0 && product.rating >= 4.5).sort((a, b) => b.reviewCount - a.reviewCount).slice(0, 4), [products]);
  const homeCategory = categories.find((category) => category === "Home and Kitchen");

  return <>
    {catalogNotice && <div className="container"><p className="site-message" role="status">{catalogNotice}</p></div>}
    {catalogReady && (catalogError || products.length === 0) && <div className="container"><p className="site-message" role="alert">{catalogError ?? "No products are currently available."}</p></div>}
    <section className="hero container">
      <div className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">A better kind of everyday</p>
          <h1>Find your new<br />favourite thing.</h1>
          <p>Good design, thoughtful details, and little things that make every day feel a little more yours.</p>
          <Link href="/products" className="button-primary">Explore the collection <ArrowRight size={16} /></Link>
        </div>
        <div className="hero-image"><Image src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=85" alt="Curated everyday fashion collection" fill priority sizes="(max-width: 700px) 100vw, 50vw" /></div>
      </div>
    </section>

    <section className="section container" id="categories">
      <div className="section-heading"><div><p className="eyebrow">A little bit of everything</p><h2>Shop by category</h2><p>Good finds for every part of your day.</p></div><Link className="text-link" href="/products">Browse all <ArrowRight size={15} /></Link></div>
      <div className="category-grid" aria-busy={!catalogReady}>{catalogReady ? categoryTiles.map((category) => <Link className="category-tile" href={`/products?category=${encodeURIComponent(category.name)}`} key={category.name}><div className="category-image">{category.image && <Image src={category.image} alt={category.name} fill sizes="(max-width: 700px) 24vw, 14vw" />}</div><strong>{category.name}</strong></Link>) : <CategoryGridSkeleton />}</div>
    </section>

    <section className="section soft">
      <div className="container">
        <div className="section-heading"><div><p className="eyebrow">Handpicked for you</p><h2>Featured products</h2><p>Popular finds from across the collection.</p></div><Link className="text-link" href="/products">Shop all <ArrowRight size={15} /></Link></div>
        <div className="product-grid" aria-busy={!catalogReady}>{catalogReady ? featured.map((product) => <ProductCard key={product.id} product={product} />) : <ProductGridSkeleton count={4} />}</div>
      </div>
    </section>

    <section className="section soft">
      <div className="container">
        <div className="section-heading"><div><p className="eyebrow">Loved by you</p><h2>Best sellers</h2><p>Customer favourites worth a closer look.</p></div><Link className="text-link" href="/products?sort=rating">See all bestsellers <ArrowRight size={15} /></Link></div>
        <div className="product-grid">{bestsellers.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      </div>
    </section>

    <section className="section container">
      <div className="promise-row">
        <div className="promise"><PackageCheck size={24} /><div><strong>Thoughtfully picked</strong><span>Quality in every detail</span></div></div>
        <div className="promise"><BadgeCheck size={24} /><div><strong>Secure checkout</strong><span>Safe, simple and easy</span></div></div>
        <div className="promise"><RefreshCw size={22} /><div><strong>Considered quality</strong><span>Good things, made to last</span></div></div>
        <div className="promise"><Headphones size={23} /><div><strong>Here to help</strong><span>People, not chatbots</span></div></div>
      </div>
    </section>

    <section className="section container" style={{paddingTop:0}}>
      <div className="editorial">
        <div className="editorial-image"><Image src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1100&q=85" alt="Warm, thoughtfully designed home" fill sizes="(max-width: 700px) 100vw, 50vw" /></div>
        <div className="editorial-copy"><p className="eyebrow">A little more you</p><h2>Make room for<br />the everyday.</h2><p>Pieces to keep, rituals to love, and small upgrades that quietly make life better.</p><Link href={homeCategory ? `/products?category=${encodeURIComponent(homeCategory)}` : "/products"} className="button-outline">Find your something <ArrowRight size={15} /></Link></div>
      </div>
    </section>

    <section className="section soft">
      <div className="container">
        <div className="section-heading"><div><p className="eyebrow">Just landed</p><h2>New things, good things</h2><p>Fresh finds for wherever the day takes you.</p></div><Link className="text-link" href="/products?sort=newest">Shop new arrivals <ArrowRight size={15} /></Link></div>
        <div className="product-grid">{newArrivals.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      </div>
    </section>

    <section className="section container">
      <div className="section-heading"><div><p className="eyebrow">A little treat</p><h2>Special offers</h2><p>Lovely finds, with a little less on the price tag.</p></div><Link className="text-link" href="/products?sort=discount">Shop all offers <ArrowRight size={15} /></Link></div>
      <div className="product-grid">{specialOffers.map((product) => <ProductCard key={product.id} product={product} />)}</div>
    </section>

    <section className="section soft">
      <div className="container">
        <div className="section-heading"><div><p className="eyebrow">Picked with you in mind</p><h2>A few good recommendations</h2><p>Well-loved picks to get your next good thing started.</p></div><Link className="text-link" href="/products?sort=rating">See all top rated <ArrowRight size={15} /></Link></div>
        <div className="product-grid">{recommended.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      </div>
    </section>

    <section className="section container">
      <div className="section-heading"><div><p className="eyebrow">Good things going around</p><h2>Trending now</h2><p>The things on everyone&apos;s mind (and wishlist).</p></div><Link className="text-link" href="/products?sort=rating">Explore what’s trending <ArrowRight size={15} /></Link></div>
      <div className="product-grid">{trending.map((product) => <ProductCard key={product.id} product={product} />)}</div>
    </section>
  </>;
}
