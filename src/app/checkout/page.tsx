"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCartActions, useCartStore, useCatalogStore, useNotifications } from "@/components/store-provider";
import { formatPrice } from "@/lib/utils";
import { getProductOptionError } from "@/lib/product-options";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

type AddressForm = { recipient_name: string; phone: string; line1: string; line2: string; city: string; state: string; postal_code: string };
type SavedAddress = Omit<AddressForm, "line2"> & { id: string; label: string; line2: string | null; is_default: boolean };
const emptyAddress: AddressForm = { recipient_name: "", phone: "", line1: "", line2: "", city: "", state: "", postal_code: "" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, ready } = useCartStore();
  const { products, catalogReady, catalogError } = useCatalogStore();
  const { clearCart } = useCartActions();
  const notify = useNotifications();
  const [address, setAddress] = useState(emptyAddress);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const submitLock = useRef(false);
  const requestId = useRef("");
  const requestStorageKey = useRef("");

  useEffect(() => {
    if (!isSupabaseConfigured()) { setAuthReady(true); return; }
    void createClient().auth.getSession().then(async ({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      const session = data.session;
      setUserEmail(session?.user.email ?? "");
      if (session) {
        requestStorageKey.current = `shopsee-checkout-request:${session.user.id}`;
        try {
          const storedRequestId = sessionStorage.getItem(requestStorageKey.current);
          requestId.current = storedRequestId && uuidPattern.test(storedRequestId) ? storedRequestId : crypto.randomUUID();
          sessionStorage.setItem(requestStorageKey.current, requestId.current);
        } catch (storageError) {
          console.error("Could not persist the checkout request ID for retry protection.", storageError);
          requestId.current = crypto.randomUUID();
          requestStorageKey.current = "";
          notify("Duplicate-order protection lasts only while this checkout page remains open.", "info");
        }
        const { data: addresses, error: addressError } = await createClient().from("addresses")
          .select("id,label,recipient_name,phone,line1,line2,city,state,postal_code,is_default")
          .eq("user_id", session.user.id)
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: false });
        if (addressError) {
          console.error("Could not load saved checkout addresses:", addressError.message);
          setError("Could not load saved addresses. You can still enter a delivery address.");
        } else {
          setSavedAddresses(addresses);
          const preferred = addresses.find((savedAddress) => savedAddress.is_default) ?? addresses[0];
          if (preferred) {
            setSelectedAddressId(preferred.id);
            setAddress({
              recipient_name: preferred.recipient_name,
              phone: preferred.phone,
              line1: preferred.line1,
              line2: preferred.line2 ?? "",
              city: preferred.city,
              state: preferred.state,
              postal_code: preferred.postal_code,
            });
          }
        }
      }
      setAuthReady(true);
    }).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Could not check your sign-in status.");
      setAuthReady(true);
    });
  }, [notify]);

  const lines = cart.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId);
    return product ? [{ ...line, product }] : [];
  });
  const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const shipping = subtotal >= 1999 ? 0 : 99;
  const hasIncompleteOptions = lines.some((line) => getProductOptionError(line.product, line));

  const selectAddress = (id: string) => {
    setSelectedAddressId(id);
    const savedAddress = savedAddresses.find((item) => item.id === id);
    setAddress(savedAddress ? {
      recipient_name: savedAddress.recipient_name,
      phone: savedAddress.phone,
      line1: savedAddress.line1,
      line2: savedAddress.line2 ?? "",
      city: savedAddress.city,
      state: savedAddress.state,
      postal_code: savedAddress.postal_code,
    } : emptyAddress);
  };

  const editAddressField = (field: keyof AddressForm, value: string) => {
    setAddress((current) => ({ ...current, [field]: value }));
    setSelectedAddressId("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;
    setError("");
    if (!isSupabaseConfigured()) { setError("Checkout is unavailable until Supabase is configured."); return; }
    submitLock.current = true;
    setBusy(true);
    try {
      const { data: { user }, error: authError } = await createClient().auth.getUser();
      if (authError || !user) { router.push("/login?next=/checkout"); return; }
      if (!requestId.current) throw new Error("Checkout is still initializing. Refresh and try again.");
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: requestId.current, address, items: lines.map((line) => ({ product_id: line.productId, quantity: line.quantity, size: line.size, color: line.color })) }),
      });
      const result = await response.json() as { error?: string; order?: { order_reference: string } };
      if (!response.ok || !result.order) throw new Error(result.error ?? "We couldn't place this order.");
      if (requestStorageKey.current) {
        try {
          sessionStorage.removeItem(requestStorageKey.current);
        } catch (storageError) {
          console.error("Could not clear the completed checkout request ID.", storageError);
        }
      }
      requestId.current = "";
      requestStorageKey.current = "";
      try {
        await clearCart(false);
      } catch (cleanupError) {
        notify(cleanupError instanceof Error ? cleanupError.message : "The order was placed, but the saved bag could not be cleared.", "error");
      }
      router.push(`/account?order=${encodeURIComponent(result.order.order_reference)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout could not be completed. Please try again.");
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  if (!ready || !catalogReady || !authReady) return <div className="container empty-state loading-state" role="status">Getting checkout ready…</div>;
  if (!lines.length) return <div className="container"><div className="empty-state" role={cart.length > 0 && catalogError ? "alert" : undefined}><h2>{cart.length > 0 && catalogError ? "Product details unavailable." : "Your bag is empty."}</h2>{cart.length > 0 && catalogError && <p>{catalogError}</p>}<Link href="/products" className="button-primary">Find something lovely</Link></div></div>;
  return <div className="container"><div className="page-intro"><p className="eyebrow">Almost yours</p><h1>Checkout</h1><p>One last step. We’ll take care of the rest.</p></div>
    {!userEmail && <div className="site-message">You’ll need to <Link href="/login?next=/checkout" style={{fontWeight:700,textDecoration:"underline"}}>sign in</Link> before placing your order.</div>}
    <form className="checkout-layout" onSubmit={submit}>
      <div><section className="checkout-panel"><h2>Delivery details</h2>{savedAddresses.length > 0 && <div className="form-field"><label htmlFor="saved-address">Use a saved address</label><select id="saved-address" value={selectedAddressId} onChange={(event) => selectAddress(event.target.value)}><option value="">Enter a new address</option>{savedAddresses.map((savedAddress) => <option key={savedAddress.id} value={savedAddress.id}>{savedAddress.label} — {savedAddress.line1}, {savedAddress.city}</option>)}</select></div>}<div className="form-field"><label htmlFor="recipient_name">Full name *</label><input id="recipient_name" autoComplete="name" required minLength={2} value={address.recipient_name} onChange={(event) => editAddressField("recipient_name", event.target.value)} /></div>
        <div className="form-field"><label htmlFor="phone">Phone number *</label><input id="phone" type="tel" autoComplete="tel" required pattern={"(?:[+0-9]|\\s|-|\\(|\\)){8,20}"} value={address.phone} onChange={(event) => editAddressField("phone", event.target.value)} /></div>
        <div className="form-field"><label htmlFor="line1">Address *</label><input id="line1" autoComplete="address-line1" required minLength={5} value={address.line1} onChange={(event) => editAddressField("line1", event.target.value)} /></div>
        <div className="form-field"><label htmlFor="line2">Apartment, floor, etc. (optional)</label><input id="line2" autoComplete="address-line2" value={address.line2} onChange={(event) => editAddressField("line2", event.target.value)} /></div>
        <div className="two-column"><div className="form-field"><label htmlFor="city">City *</label><input id="city" autoComplete="address-level2" required minLength={2} value={address.city} onChange={(event) => editAddressField("city", event.target.value)} /></div><div className="form-field"><label htmlFor="state">State *</label><input id="state" autoComplete="address-level1" required minLength={2} value={address.state} onChange={(event) => editAddressField("state", event.target.value)} /></div></div>
        <div className="form-field"><label htmlFor="postal_code">PIN code *</label><input id="postal_code" autoComplete="postal-code" required minLength={4} maxLength={12} value={address.postal_code} onChange={(event) => editAddressField("postal_code", event.target.value)} /></div>
      </section>
        <section className="checkout-panel"><h2>Payment</h2><label className="filter-option"><input type="radio" checked readOnly />Cash on delivery</label><p className="muted-note" style={{textAlign:"left"}}>Pay in cash when your order arrives. No online payment is collected.</p></section>
      </div>
      <aside className="summary-card"><h2>Your order</h2>{lines.map((line) => <div className="checkout-item" key={`${line.productId}-${line.size ?? ""}-${line.color ?? ""}`}><div className="cart-thumb">{line.product.image && <Image src={line.product.image} alt={line.product.name} fill sizes="64px" />}</div><div><strong>{line.product.name}</strong><p>{line.quantity} × {formatPrice(line.product.price)}</p>{(line.size || line.color) && <p>{[line.size && `Size: ${line.size}`, line.color && `Colour: ${line.color}`].filter(Boolean).join(" · ")}</p>}{getProductOptionError(line.product, line) && <p className="form-error">Choose the required options before checkout.</p>}</div><b>{formatPrice(line.product.price * line.quantity)}</b></div>)}
        <div className="summary-line"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div><div className="summary-line"><span>Delivery</span><span>{shipping ? formatPrice(shipping) : "Free"}</span></div><div className="summary-line summary-total"><span>Total</span><span>{formatPrice(subtotal + shipping)}</span></div>
        {error && <p className="form-error" role="alert">{error}</p>}{hasIncompleteOptions && <p className="form-error" role="alert">Return to your <Link href="/cart">bag</Link>, remove items with missing options, and add them again from their product pages.</p>}<button className="button-primary button-full" disabled={busy || !userEmail || hasIncompleteOptions}>{busy ? "Placing your order…" : "Place order · Cash on delivery"}</button><p className="muted-note">By placing your order, you agree to our terms.</p>
      </aside>
    </form>
  </div>;
}
