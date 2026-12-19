"use client";

import Image from "next/image";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useCartActions, useCartStore, useCatalogStore, useNotifications } from "@/components/store-provider";
import { formatPrice } from "@/lib/utils";
import { getProductOptionError } from "@/lib/product-options";

export default function CartPage() {
  const { cart, ready } = useCartStore();
  const { products, catalogReady, catalogError } = useCatalogStore();
  const { removeFromCart, setQuantity, clearCart } = useCartActions();
  const notify = useNotifications();
  const [cartPending, setCartPending] = useState(false);
  const updateQuantity = async (line: (typeof cart)[number], quantity: number) => {
    if (cartPending) return;
    setCartPending(true);
    try {
      await setQuantity(line, quantity);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update your cart.", "error");
    } finally {
      setCartPending(false);
    }
  };
  const remove = async (line: (typeof cart)[number]) => {
    if (cartPending) return;
    setCartPending(true);
    try {
      await removeFromCart(line);
      notify("Product removed from your cart.", "info");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not remove this product from your cart.", "error");
    } finally {
      setCartPending(false);
    }
  };
  const clearSavedCart = async () => {
    if (cartPending) return;
    setCartPending(true);
    try {
      await clearCart();
      notify("Saved cart items cleared.", "info");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not clear your cart.", "error");
    } finally {
      setCartPending(false);
    }
  };
  const lines = cart.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId);
    return product ? [{ ...line, product }] : [];
  });
  const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const shipping = subtotal === 0 || subtotal >= 1999 ? 0 : 99;

  return <div className="container">
    <div className="page-intro"><p className="eyebrow">Your good finds</p><h1>Your bag</h1><p>{lines.length} {lines.length === 1 ? "item" : "items"} saved for later-you.</p></div>
    {!ready || !catalogReady ? <div className="empty-state loading-state" role="status">Loading your bag…</div> : lines.length === 0 && cart.length > 0 && catalogError ? <div className="empty-state" role="alert"><h2>Bag items unavailable.</h2><p>{catalogError}</p><button type="button" className="button-outline" disabled={cartPending} onClick={() => void clearSavedCart()}>Clear saved bag</button></div> : lines.length === 0 ? <div className="empty-state"><h2>Your bag is taking a little breather.</h2><p>Find something that feels like you.</p><Link className="button-primary" href="/products">Explore the collection</Link></div> : <div className="cart-layout">
      <div>{lines.map((line) => <article className="cart-item" key={`${line.product.id}-${line.size ?? ""}-${line.color ?? ""}`}>
        <Link href={`/products/${line.product.slug}`} className="cart-thumb">{line.product.image && <Image src={line.product.image} alt={line.product.name} fill sizes="110px" />}</Link>
        <div><p className="eyebrow">{line.product.brand}</p><Link href={`/products/${line.product.slug}`}><h3>{line.product.name}</h3></Link>{(line.size || line.color) && <p>{[line.size && `Size: ${line.size}`, line.color && `Colour: ${line.color}`].filter(Boolean).join(" · ")}</p>}{getProductOptionError(line.product, line) && <p className="form-error">This saved item needs options. Remove it, then choose its options on the product page.</p>}
          <div className="quantity-control" style={{height:32,width:95,marginTop:10}}><button type="button" aria-label="Decrease quantity" disabled={cartPending} onClick={() => void updateQuantity(line, line.quantity - 1)}>−</button><span>{line.quantity}</span><button type="button" aria-label="Increase quantity" disabled={cartPending || line.quantity >= line.product.stock} onClick={() => void updateQuantity(line, Math.min(line.product.stock, line.quantity + 1))}>+</button></div>
        </div>
        <div className="cart-item-actions"><strong>{formatPrice(line.product.price * line.quantity)}</strong><button type="button" disabled={cartPending} onClick={() => void remove(line)}><Trash2 size={14} style={{verticalAlign:"middle"}} /> Remove</button></div>
      </article>)}</div>
      <aside className="summary-card"><h2>Order summary</h2><div className="summary-line"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div><div className="summary-line"><span>Delivery</span><span>{shipping === 0 ? "Free" : formatPrice(shipping)}</span></div><div className="summary-line summary-total"><span>Total</span><span>{formatPrice(subtotal + shipping)}</span></div><Link href="/checkout" className="button-primary button-full">Continue to checkout</Link><p className="muted-note">Cash on delivery available · Shipping calculated at checkout</p><Link href="/products" className="text-link" style={{justifyContent:"center",marginTop:14}}>← Keep browsing</Link></aside>
    </div>}
  </div>;
}
