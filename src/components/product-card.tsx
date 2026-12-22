"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, Star } from "lucide-react";
import { memo, useRef, useState } from "react";
import type { Product } from "@/lib/types";
import { discountPercent, formatPrice } from "@/lib/utils";
import { getProductOptions } from "@/lib/product-options";
import { useCartActions, useNotifications, useWishlistStore } from "@/components/store-provider";

export const ProductCard = memo(function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { wishlist, toggleWishlist } = useWishlistStore();
  const { addToCart } = useCartActions();
  const notify = useNotifications();
  const [wishlistPending, setWishlistPending] = useState(false);
  const [cartPending, setCartPending] = useState(false);
  const lastAddAt = useRef<number | null>(null);
  const saved = wishlist.includes(product.id);
  const options = getProductOptions(product);
  const needsOptions = options.sizes.length > 0 || options.colors.length > 0;
  const add = async () => {
    const now = Date.now();
    if (cartPending || product.stock < 1 || (lastAddAt.current !== null && now - lastAddAt.current < 300)) return;
    lastAddAt.current = now;
    setCartPending(true);
    try {
      await addToCart({ productId: product.id, quantity: 1 });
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

  return (
    <article className="product-card group">
      <div className="product-card-image">
        <Link href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
          {product.image && <Image src={product.image} alt={product.name} fill priority={priority} sizes="(max-width: 640px) 48vw, (max-width: 1024px) 30vw, 22vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />}
        </Link>
        {(product.stock < 1 || discountPercent(product.price, product.originalPrice) > 0) && <span className="discount-tag">{product.stock > 0 ? `${discountPercent(product.price, product.originalPrice)}% off` : "Out of stock"}</span>}
        <button type="button" className={`icon-button wishlist-toggle ${saved ? "is-saved" : ""}`} disabled={wishlistPending} aria-pressed={saved} onClick={() => void toggleSaved()} aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}>
          <Heart size={18} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="product-card-info">
        <p className="eyebrow">{product.brand}</p>
        <Link href={`/products/${product.slug}`} className="product-name">{product.name}</Link>
        <p className="product-card-description">{product.description}</p>
        <div className="rating"><Star size={14} fill="currentColor" /> <span>{product.rating}</span><span className="muted">({product.reviewCount.toLocaleString()})</span></div>
        <div className="price-line"><strong>{formatPrice(product.price)}</strong><del>{formatPrice(product.originalPrice)}</del></div>
        <div className="product-card-actions">
          <Link className="button-outline button-small" href={`/products/${product.slug}`}>View details</Link>
          {product.stock < 1
            ? <button type="button" className="button-primary button-small" disabled>Out of stock</button>
            : needsOptions
              ? <Link className="button-primary button-small" href={`/products/${product.slug}`} aria-label={`Choose options for ${product.name}`}>Choose options</Link>
              : <button type="button" className="button-primary button-small" disabled={cartPending} onClick={() => void add()}>{cartPending ? "Adding…" : "Add to cart"}</button>}
        </div>
      </div>
    </article>
  );
});
