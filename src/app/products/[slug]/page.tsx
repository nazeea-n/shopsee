"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Heart, ShieldCheck, Truck } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { useCartActions, useCatalogStore, useNotifications, useWishlistStore } from "@/components/store-provider";
import { discountPercent, formatPrice } from "@/lib/utils";
import { getProductOptionError, getProductOptions } from "@/lib/product-options";
import { notFound } from "next/navigation";

export default function ProductPage() {
  const params = useParams<{ slug: string }>();
  const { products, catalogReady, catalogError } = useCatalogStore();
  const { addToCart } = useCartActions();
  const { wishlist, toggleWishlist } = useWishlistStore();
  const notify = useNotifications();
  const product = products.find((item) => item.slug === params.slug);
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [optionError, setOptionError] = useState("");
  const [wishlistPending, setWishlistPending] = useState(false);
  const [cartPending, setCartPending] = useState(false);
  const lastAddAt = useRef<number | null>(null);
  const related = useMemo(() => product ? products.filter((item) => item.category === product.category && item.id !== product.id).slice(0, 4) : [], [product, products]);
  const options = product ? getProductOptions(product) : { sizes: [], colors: [] };
  useEffect(() => {
    setQuantity(1);
    setSelectedSize("");
    setSelectedColor("");
    setOptionError("");
  }, [product?.id]);
  if (!product && !catalogReady) return <div className="container empty-state loading-state" role="status">Finding that good thing…</div>;
  if (!product && catalogError) return <div className="container empty-state" role="alert"><h2>Catalogue unavailable</h2><p>{catalogError}</p></div>;
  if (!product) notFound();

  const add = async () => {
    const now = Date.now();
    if (cartPending || product.stock < 1 || (lastAddAt.current !== null && now - lastAddAt.current < 300)) return;
    const selectionError = getProductOptionError(product, { size: selectedSize, color: selectedColor });
    if (selectionError) {
      setOptionError(selectionError);
      return;
    }
    setOptionError("");
    lastAddAt.current = now;
    setCartPending(true);
    try {
      await addToCart({ productId: product.id, quantity: Math.min(quantity, product.stock), size: selectedSize || undefined, color: selectedColor || undefined });
      notify("Product added to cart successfully.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not add this product to your cart.", "error");
    } finally {
      setCartPending(false);
    }
  };
  const toggleSaved = async () => {
    if (wishlistPending) return;
    setWishlistPending(true);
    try {
      await toggleWishlist(product.id);
      notify(saved ? "Product removed from your wishlist." : "Product added to your wishlist.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update your wishlist.", "error");
    } finally {
      setWishlistPending(false);
    }
  };
  const saved = wishlist.includes(product.id);

  return <>
    <div className="container"><p className="breadcrumb" style={{paddingTop:22}}><Link href="/">Home</Link> &nbsp;/&nbsp; <Link href="/products">Shop all</Link> &nbsp;/&nbsp; {product.name}</p>
      <section className="product-detail">
        <div className="detail-image">{product.image && <Image src={product.image} alt={product.name} fill sizes="(max-width: 700px) 100vw, 52vw" priority />}</div>
        <div className="detail-copy">
          <p className="eyebrow">{product.brand} &nbsp;·&nbsp; {product.category}</p>
          <h1>{product.name}</h1>
          <div className="rating"><span>★</span><strong>{product.rating}</strong><span className="muted">({product.reviewCount.toLocaleString()} reviews)</span></div>
          <div className="price-line detail-price"><strong>{formatPrice(product.price)}</strong><del>{formatPrice(product.originalPrice)}</del><span className="discount-note">Save {discountPercent(product.price, product.originalPrice)}%</span></div>
          <p className="detail-description">{product.fullDescription || product.description}</p>
          {options.sizes.length > 0 && <div className="option-group"><span className="option-label">Size {selectedSize && `· ${selectedSize}`}</span><div className="option-chips">{options.sizes.map((size) => <button type="button" key={size} className={`option-chip ${selectedSize === size ? "selected" : ""}`} aria-pressed={selectedSize === size} onClick={() => { setSelectedSize(size); setOptionError(""); }}>{size}</button>)}</div></div>}
          {options.colors.length > 0 && <div className="option-group"><span className="option-label">Colour {selectedColor && `· ${selectedColor}`}</span><div className="option-chips">{options.colors.map((color) => <button type="button" key={color} className={`option-chip ${selectedColor === color ? "selected" : ""}`} aria-pressed={selectedColor === color} onClick={() => { setSelectedColor(color); setOptionError(""); }}>{color}</button>)}</div></div>}
          {optionError && <p className="form-error" role="alert">{optionError}</p>}
          <p className={`stock-note ${product.stock === 0 ? "out" : ""}`}>{product.availability} — {product.stock} available</p>
          <span className="option-label">Quantity</span><div className="quantity-control"><button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button><span>{quantity}</span><button type="button" aria-label="Increase quantity" disabled={product.stock < 1 || quantity >= product.stock} onClick={() => setQuantity(Math.min(product.stock || 1, quantity + 1))}>+</button></div>
          <div className="detail-actions"><button type="button" className="button-primary" disabled={product.stock < 1 || cartPending} onClick={() => void add()}>{cartPending ? "Adding…" : "Add to cart — " + formatPrice(product.price * quantity)}</button><button type="button" className={`icon-button ${saved ? "is-saved" : ""}`} disabled={wishlistPending} aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Add to wishlist"} onClick={() => void toggleSaved()}><Heart size={19} fill={saved ? "currentColor" : "none"} /></button></div>
          <div className="detail-benefits"><div><Truck size={15} style={{verticalAlign:"middle",marginRight:8}}/>Free delivery on orders over ₹1,999</div><div><ShieldCheck size={15} style={{verticalAlign:"middle",marginRight:8}}/>Secure checkout · Cash on delivery</div></div>
        </div>
      </section>
      {related.length > 0 && <section className="section related"><div className="section-heading"><div><p className="eyebrow">A few more good finds</p><h2>You may also like</h2></div><Link href={`/products?category=${encodeURIComponent(product.category)}`} className="text-link">View category →</Link></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></section>}
    </div>
  </>;
}
