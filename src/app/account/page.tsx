"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatPrice } from "@/lib/utils";

type Address = { id: string; label: string; recipient_name: string; phone: string; line1: string; line2: string | null; city: string; state: string; postal_code: string; is_default: boolean };
type OrderItem = { id: string; product_name: string; brand: string; quantity: number; unit_price: number; size: string | null; color: string | null };
type Order = { id: string; order_reference: string; status: string; total_amount: number; created_at: string; delivery_address: Address; order_items: OrderItem[] };
type Profile = { full_name: string; phone: string; role: string };
type NewAddress = Omit<Address, "id" | "is_default">;
const blankAddress: NewAddress = { label:"Home", recipient_name:"", phone:"", line1:"", line2:"", city:"", state:"", postal_code:"" };

export default function AccountPage() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<Profile>({ full_name:"", phone:"", role:"customer" });
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tab, setTab] = useState<"profile" | "addresses" | "orders">("profile");
  const [addressForm, setAddressForm] = useState<NewAddress>(blankAddress);
  const [addressOpen, setAddressOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [orderReference, setOrderReference] = useState("");

  const loadAccount = useCallback(async () => {
    if (!isSupabaseConfigured()) { setLoading(false); setError("Configure Supabase to use your customer account."); return; }
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { router.replace("/login?next=/account"); return; }
    setUserId(user.id); setEmail(user.email ?? "");
    const [profileResult, addressResult, orderResult] = await Promise.all([
      supabase.from("profiles").select("full_name,phone,role").eq("id", user.id).single(),
      supabase.from("addresses").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("orders").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    if (profileResult.error || addressResult.error || orderResult.error) {
      setError(profileResult.error?.message ?? addressResult.error?.message ?? orderResult.error?.message ?? "Could not load your account.");
      setLoading(false); return;
    }
    setProfile(profileResult.data);
    setAddresses(addressResult.data);
    const orderIds = orderResult.data.map((order) => order.id);
    const itemsResult = orderIds.length
      ? await supabase.from("order_items").select("*").in("order_id", orderIds)
      : { data: [], error: null };
    if (itemsResult.error) { setError(itemsResult.error.message); setLoading(false); return; }
    setOrders(orderResult.data.map((order) => ({ ...order, order_items: (itemsResult.data ?? []).filter((item) => item.order_id === order.id) })));
    setLoading(false);
  }, [router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setOrderReference(params.get("order") ?? "");
    const requestedTab = params.get("tab");
    if (requestedTab === "orders" || requestedTab === "addresses" || requestedTab === "profile") setTab(requestedTab);
    if (params.get("order")) setTab("orders");
    void loadAccount().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Could not load your account.");
      setLoading(false);
    });
  }, [loadAccount]);

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setMessage("");
    try {
      const { error: saveError } = await createClient().from("profiles")
        .update({ full_name: profile.full_name.trim(), phone: profile.phone.trim() || null }).eq("id", userId);
      if (saveError) throw saveError;
      setMessage("Your profile has been updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update your profile.");
    }
  };

  const saveAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setMessage("");
    const payload = {
      ...addressForm,
      label: addressForm.label.trim(),
      recipient_name: addressForm.recipient_name.trim(),
      phone: addressForm.phone.trim(),
      line1: addressForm.line1.trim(),
      line2: addressForm.line2?.trim() || null,
      city: addressForm.city.trim(),
      state: addressForm.state.trim(),
      postal_code: addressForm.postal_code.trim(),
    };
    try {
      const supabase = createClient();
      if (editingAddressId) {
        const { error: saveError } = await supabase.from("addresses").update(payload)
          .eq("id", editingAddressId).eq("user_id", userId).select("id").single();
        if (saveError) throw saveError;
      } else {
        const { error: saveError } = await supabase.from("addresses").insert({ ...payload, user_id: userId });
        if (saveError) throw saveError;
      }
      setAddressForm(blankAddress);
      setAddressOpen(false);
      setEditingAddressId("");
      setMessage(editingAddressId ? "Your address has been updated." : "Your address has been saved.");
      await loadAccount();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your address.");
    }
  };

  const deleteAddress = async (id: string) => {
    setError(""); setMessage("");
    try {
      const { error: deleteError } = await createClient().from("addresses").delete().eq("id", id).eq("user_id", userId);
      if (deleteError) throw deleteError;
      setAddresses((current) => current.filter((address) => address.id !== id));
      setMessage("Address removed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove this address.");
    }
  };

  const logout = async () => {
    try {
      const { error: signOutError } = await createClient().auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
    }
  };

  const editAddress = (address: Address) => {
    setAddressForm({
      label: address.label,
      recipient_name: address.recipient_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postal_code: address.postal_code,
    });
    setEditingAddressId(address.id);
    setAddressOpen(true);
    setError("");
    setMessage("");
  };

  const cancelAddressEdit = () => {
    setAddressForm(blankAddress);
    setEditingAddressId("");
    setAddressOpen(false);
  };

  const startAddressCreation = () => {
    setAddressForm(blankAddress);
    setEditingAddressId("");
    setAddressOpen(true);
    setError("");
    setMessage("");
  };

  if (loading) return <div className="container empty-state loading-state" role="status">Getting your account ready…</div>;
  if (!userId) return <div className="container"><div className="empty-state"><h2>Your account is waiting.</h2><p>{error}</p><Link className="button-primary" href="/login">Sign in</Link></div></div>;

  return <div className="container"><div className="page-intro"><p className="eyebrow">Your SHOPSEE</p><h1>Hello, {profile.full_name.split(" ")[0] || "there"}.</h1><p>{email}</p></div>
    <div className="account-layout">
      <nav className="account-menu" aria-label="Account navigation">
        <button className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}>My profile</button>
        <button className={tab === "addresses" ? "active" : ""} onClick={() => setTab("addresses")}>Manage addresses</button>
        <button className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>My orders ({orders.length})</button>
        <Link href="/wishlist">My wishlist</Link>
        {profile.role === "admin" && <Link href="/admin">Admin dashboard</Link>}
        <button onClick={logout}>Sign out</button>
      </nav>
      <section className="account-panel">
        {orderReference && <div className="form-success" role="status">Thank you! Order <strong>{orderReference}</strong> is confirmed as cash on delivery. You can follow its status in My orders.</div>}
        {message && <p className="form-success" role="status">{message}</p>}{error && <p className="form-error" role="alert">{error}</p>}
        {tab === "profile" && <><h2>My profile</h2><form onSubmit={saveProfile}><div className="form-field"><label htmlFor="full_name">Full name</label><input id="full_name" required minLength={2} value={profile.full_name} onChange={(event) => setProfile({...profile, full_name:event.target.value})} /></div><div className="form-field"><label htmlFor="profile_email">Email address</label><input id="profile_email" value={email} readOnly /></div><div className="form-field"><label htmlFor="profile_phone">Phone number</label><input id="profile_phone" type="tel" value={profile.phone ?? ""} onChange={(event) => setProfile({...profile, phone:event.target.value})} /></div><button className="button-primary">Save profile</button></form></>}
        {tab === "addresses" && <><div className="section-heading"><h2>Manage addresses</h2><button className="button-outline button-small" onClick={addressOpen ? cancelAddressEdit : startAddressCreation}>{addressOpen ? "Cancel" : "Add address"}</button></div>{addressOpen && <form onSubmit={saveAddress}><div className="two-column"><div className="form-field"><label htmlFor="address-label">Label</label><input id="address-label" required value={addressForm.label} onChange={(event) => setAddressForm({...addressForm,label:event.target.value})} /></div><div className="form-field"><label htmlFor="address-recipient">Recipient</label><input id="address-recipient" required value={addressForm.recipient_name} onChange={(event) => setAddressForm({...addressForm,recipient_name:event.target.value})} /></div></div><div className="form-field"><label htmlFor="address-phone">Phone</label><input id="address-phone" required type="tel" pattern={"(?:[+0-9]|\\s|-|\\(|\\)){8,20}"} value={addressForm.phone} onChange={(event) => setAddressForm({...addressForm,phone:event.target.value})} /></div><div className="form-field"><label htmlFor="address-line1">Address line 1</label><input id="address-line1" required minLength={5} value={addressForm.line1} onChange={(event) => setAddressForm({...addressForm,line1:event.target.value})} /></div><div className="form-field"><label htmlFor="address-line2">Address line 2</label><input id="address-line2" value={addressForm.line2 ?? ""} onChange={(event) => setAddressForm({...addressForm,line2:event.target.value})} /></div><div className="two-column">{(["city","state","postal_code"] as const).map((field) => <div className="form-field" key={field}><label htmlFor={`address-${field}`}>{field.replace("_"," ")}</label><input id={`address-${field}`} required minLength={field === "postal_code" ? 4 : 2} maxLength={field === "postal_code" ? 12 : 100} value={addressForm[field]} onChange={(event) => setAddressForm({...addressForm,[field]:event.target.value})} /></div>)}</div><button className="button-primary">{editingAddressId ? "Update address" : "Save address"}</button></form>}{addresses.length ? addresses.map((address) => <div className="order-card" key={address.id}><div><strong>{address.label}</strong><p>{address.recipient_name} · {address.phone}</p><p>{address.line1}{address.line2 ? `, ${address.line2}` : ""}, {address.city}, {address.state} {address.postal_code}</p></div><div className="inline-actions"><button className="button-outline button-small" onClick={() => editAddress(address)}>Edit</button><button className="button-outline button-small" onClick={() => void deleteAddress(address.id)}>Remove</button></div></div>) : <div className="empty-state"><p>No saved addresses yet.</p></div>}</>}
        {tab === "orders" && <><h2>My orders</h2>{orders.length ? orders.map((order) => <details className="order-card order-details" key={order.id}><summary><div><strong>{order.order_reference}</strong><p>{new Date(order.created_at).toLocaleDateString()} · {order.order_items.length} items · {formatPrice(Number(order.total_amount))}</p></div><span className="status-pill">{order.status}</span></summary><div className="order-detail-content"><p><strong>Tracking status:</strong> {order.status === "shipped" ? "Your order is on its way." : order.status === "delivered" ? "Delivered — we hope you love it." : `Order ${order.status}.`}</p>{order.order_items.map((item) => {
          const variant = [item.size && `Size: ${item.size}`, item.color && `Colour: ${item.color}`].filter(Boolean).join(" · ");
          return <p key={item.id}>{item.quantity} × {item.product_name}{variant && ` · ${variant}`} — {formatPrice(Number(item.unit_price) * item.quantity)}</p>;
        })}<p><strong>Delivery to:</strong> {order.delivery_address.line1}, {order.delivery_address.city}, {order.delivery_address.state} {order.delivery_address.postal_code}</p><p>Payment: Cash on delivery</p></div></details>) : <div className="empty-state"><p>You haven’t placed an order yet.</p><Link href="/products" className="button-outline">Explore the collection</Link></div>}</>}
      </section>
    </div>
  </div>;
}
