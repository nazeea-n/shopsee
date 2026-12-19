"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { useCartStore, useCatalogStore, useNotifications, useWishlistStore } from "@/components/store-provider";
import { getProductOptions } from "@/lib/product-options";

export default function WishlistPage() {
  const { wishlist, moveToCart } = useWishlistStore();
  const { products, catalogReady, catalogError } = useCatalogStore();
  const { ready } = useCartStore();
  const notify = useNotifications();
  const [movingId, setMovingId] = useState("");
  const saved = products.filter((product) => wishlist.includes(product.id));
  const move = async (productId: string) => {
    if (movingId) return;
    setMovingId(productId);
    try {
      await moveToCart(productId);
      notify("Product moved to your cart successfully.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not move this product to your cart.", "error");
    } finally {
      setMovingId("");
    }
  };
  return <div className="container"><div className="page-intro"><p className="eyebrow">Things you love</p><h1>Your wishlist</h1><p>A little place for all the things you’re thinking about.</p></div>
    {!ready || !catalogReady ? <div className="empty-state loading-state" role="status">Loading your wishlist…</div> : saved.length ? <div className="product-grid" style={{paddingBottom:70}}>{saved.map((product, index) => {
      const options = getProductOptions(product);
      const needsOptions = options.sizes.length > 0 || options.colors.length > 0;
      return <div className="wishlist-grid-item" key={product.id}><ProductCard product={product} priority={index === 0} />{!needsOptions && <button type="button" className="button-outline wishlist-move" disabled={product.stock < 1 || Boolean(movingId)} onClick={() => void move(product.id)}>{product.stock < 1 ? "Out of stock" : movingId === product.id ? "Moving…" : "Move to cart"}</button>}</div>;
    })}</div> : wishlist.length > 0 && catalogError ? <div className="empty-state" role="alert"><h2>Saved items unavailable.</h2><p>{catalogError}</p></div> : <div className="empty-state"><h2>Your wishlist is a blank canvas.</h2><p>Tap the little heart on anything you love and it’ll be here.</p><Link href="/products" className="button-primary">Find something lovely <ArrowRight size={15} /></Link></div>}
  </div>;
}
