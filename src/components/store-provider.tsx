"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { CartLine, Product } from "@/lib/types";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { categories as demoCategories, products as demoProducts } from "@/lib/products";
import { getProductOptionError } from "@/lib/product-options";

export type ToastType = "success" | "error" | "info";
type ToastMessage = { id: number; message: string; type: ToastType };

type StoreContextValue = {
  cart: CartLine[];
  wishlist: string[];
  products: Product[];
  categories: string[];
  catalogReady: boolean;
  catalogError: string | null;
  catalogNotice: string | null;
  ready: boolean;
  notify: (message: string, type?: ToastType) => void;
  addToCart: (line: CartLine) => Promise<void>;
  removeFromCart: (line: CartLine) => Promise<void>;
  setQuantity: (line: CartLine, quantity: number) => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  moveToCart: (productId: string) => Promise<void>;
  clearCart: (sync?: boolean) => Promise<void>;
};

type CatalogContextValue = Pick<StoreContextValue, "products" | "categories" | "catalogReady" | "catalogError" | "catalogNotice">;
type CartContextValue = Pick<StoreContextValue, "cart" | "ready">;
type CartActionsContextValue = Pick<StoreContextValue, "addToCart" | "removeFromCart" | "setQuantity" | "clearCart">;
type WishlistContextValue = Pick<StoreContextValue, "wishlist" | "toggleWishlist" | "moveToCart">;

const CatalogContext = createContext<CatalogContextValue | null>(null);
const CartContext = createContext<CartContextValue | null>(null);
const CartActionsContext = createContext<CartActionsContextValue | null>(null);
const WishlistContext = createContext<WishlistContextValue | null>(null);
const NotificationsContext = createContext<StoreContextValue["notify"] | null>(null);
const CART_KEY = "shopsee-cart";
const WISHLIST_KEY = "shopsee-wishlist";

type SavedCartItem = { product_id: string; quantity: number; size: string | null; color: string | null };

function isCartLine(value: unknown): value is CartLine {
  if (!value || typeof value !== "object") return false;
  const line = value as Record<string, unknown>;
  return typeof line.productId === "string" && Number.isInteger(line.quantity) && Number(line.quantity) > 0 && Number(line.quantity) <= 20
    && (line.size === undefined || typeof line.size === "string")
    && (line.color === undefined || typeof line.color === "string");
}

function isSavedCartItem(value: unknown): value is SavedCartItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.product_id === "string" && Number.isInteger(item.quantity) && Number(item.quantity) > 0
    && (item.size === null || typeof item.size === "string")
    && (item.color === null || typeof item.color === "string");
}

function cartLineKey(line: CartLine) {
  return JSON.stringify([line.productId, line.size ?? "", line.color ?? ""]);
}

function mergeCartLines(remote: CartLine[], local: CartLine[]) {
  const merged = new Map(remote.map((line) => [cartLineKey(line), line]));
  for (const line of local) {
    const key = cartLineKey(line);
    const existing = merged.get(key);
    merged.set(key, existing ? { ...existing, quantity: existing.quantity + line.quantity } : line);
  }
  return [...merged.values()];
}

function sameCart(left: CartLine[], right: CartLine[]) {
  if (left.length !== right.length) return false;
  const quantities = new Map(left.map((line) => [cartLineKey(line), line.quantity]));
  return right.every((line) => quantities.get(cartLineKey(line)) === line.quantity);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);
  const [catalogReady, setCatalogReady] = useState(false);
  const [ready, setReady] = useState(false);
  const cartRef = useRef<CartLine[]>([]);
  const cartOwnerRef = useRef<string | null>(null);
  const cartSyncQueue = useRef<Promise<void>>(Promise.resolve());
  const wishlistRef = useRef<string[]>([]);
  const wishlistUpdates = useRef(new Set<string>());
  const toastSequence = useRef(0);

  const notify = useCallback((message: string, type: ToastType = "info") => {
    const id = ++toastSequence.current;
    setToasts((current) => [...current, { id, message, type }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const persistCart = useCallback(async (lines: CartLine[], expectedUserId: string | null = cartOwnerRef.current) => {
    if (!isSupabaseConfigured()) return;
    if (!expectedUserId) return;
    if (lines.length > 50 || lines.some((line) => line.quantity > 20)) {
      throw new Error("Your bag exceeds the account limits of 50 items and 20 units per product.");
    }
    const request = cartSyncQueue.current.catch(() => undefined).then(async () => {
      const { data, error } = await createClient().auth.getSession();
      if (error) throw error;
      if (!data.session || data.session.user.id !== expectedUserId) {
        throw new Error("Your signed-in account changed before the bag could be saved.");
      }
      const response = await fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((line) => ({
            product_id: line.productId,
            quantity: line.quantity,
            size: line.size,
            color: line.color,
          })),
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save your bag to your account.");
    });
    cartSyncQueue.current = request.then(() => undefined, () => undefined);
    try {
      await request;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "The account cart could not be updated.";
      throw new Error(`Your bag is saved on this device, but account sync failed: ${reason}`);
    }
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      const savedCart = localStorage.getItem(CART_KEY);
      const savedWishlist = localStorage.getItem(WISHLIST_KEY);
      if (savedCart) {
        const parsed: unknown = JSON.parse(savedCart);
        if (Array.isArray(parsed)) {
          const restoredCart = parsed.filter(isCartLine);
          cartRef.current = restoredCart;
          setCart(restoredCart);
        }
      }
      if (savedWishlist) {
        const parsed: unknown = JSON.parse(savedWishlist);
        if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
          wishlistRef.current = parsed;
          setWishlist(parsed);
        }
      }
    } catch (error) {
      console.error("Could not restore saved SHOPSEE data.", error);
      notify("Some saved SHOPSEE data could not be restored.", "error");
    }
    setReady(true);

    if (isSupabaseConfigured()) {
      void fetch("/api/catalog").then(async (response) => {
        const result = await response.json() as { products?: Product[]; categories?: string[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load the live product catalogue.");
        if (!Array.isArray(result.products)) throw new Error("The product catalogue response was invalid.");
        if (!Array.isArray(result.categories)) throw new Error("The product categories response was invalid.");
        setCatalog(result.products);
        setCategories(result.categories);
        setCatalogError(result.products.length ? null : "Supabase is connected, but the catalogue is empty. Apply the catalogue seed at supabase/seed.sql.");
        setCatalogNotice(null);
      }).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Could not load the live product catalogue.";
        setCatalog([]);
        setCategories([]);
        setCatalogError(message);
        setCatalogNotice(null);
        console.error("Could not load live SHOPSEE products.", error);
      })
        .finally(() => setCatalogReady(true));
      const syncAccountWishlist = async () => {
        const response = await fetch("/api/wishlist");
        const result = await response.json() as { productIds?: string[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load your saved items from your account.");
        if (!Array.isArray(result.productIds) || !result.productIds.every((id) => typeof id === "string")) {
          throw new Error("Your saved items response was invalid.");
        }
        wishlistRef.current = result.productIds;
        setWishlist(result.productIds);
        try {
          localStorage.setItem(WISHLIST_KEY, JSON.stringify(result.productIds));
        } catch (error) {
          console.error("Could not cache account wishlist data.", error);
          notify("Your saved items are available for this session but could not be cached on this device.", "error");
        }
      };
      let cartSync: { userId: string; generation: number; promise: Promise<void> } | null = null;
      let cartSyncGeneration = 0;
      const clearLocalCart = () => {
        cartOwnerRef.current = null;
        cartRef.current = [];
        setCart([]);
        try {
          localStorage.setItem(CART_KEY, "[]");
        } catch (error) {
          console.error("Could not clear the previous account cart from this device.", error);
          notify("The previous account bag could not be cleared from this device.", "error");
        }
      };
      const syncAccountCart = (userId: string): Promise<void> => {
        if (cartSync?.userId === userId) return cartSync.promise;
        if (!cartSync && cartOwnerRef.current === userId) return Promise.resolve();
        const generation = ++cartSyncGeneration;
        if ((cartOwnerRef.current && cartOwnerRef.current !== userId) || (cartSync && cartSync.userId !== userId)) {
          clearLocalCart();
        }
        const promise = (async () => {
          const response = await fetch("/api/cart");
          const result = await response.json() as { items?: unknown; error?: string };
          if (generation !== cartSyncGeneration) return;
          if (!response.ok) throw new Error(result.error ?? "Could not load your saved bag from your account.");
          if (!Array.isArray(result.items) || !result.items.every(isSavedCartItem)) {
            throw new Error("Your saved bag response was invalid.");
          }
          const accountCart = result.items.map((item): CartLine => ({
            productId: item.product_id,
            quantity: item.quantity,
            size: item.size ?? undefined,
            color: item.color ?? undefined,
          }));
          const guestCart = cartOwnerRef.current === null ? cartRef.current : [];
          const mergedCart = mergeCartLines(accountCart, guestCart);
          cartOwnerRef.current = userId;
          cartRef.current = mergedCart;
          setCart(mergedCart);
          try {
            localStorage.setItem(CART_KEY, JSON.stringify(mergedCart));
          } catch (error) {
            console.error("Could not cache account cart data.", error);
            notify("Your saved bag is available for this session but could not be cached on this device.", "error");
          }
          if (!sameCart(accountCart, mergedCart)) await persistCart(mergedCart, userId);
        })().catch((error: unknown) => {
          if (generation !== cartSyncGeneration) return;
          throw error;
        }).finally(() => {
          if (generation === cartSyncGeneration) cartSync = null;
        });
        cartSync = { userId, generation, promise };
        return promise;
      };
      const supabase = createClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_IN" && session) window.setTimeout(() => {
          void Promise.all([syncAccountWishlist(), syncAccountCart(session.user.id)]).catch((error: unknown) => {
            console.error("Could not synchronize your saved items.", error);
            notify(error instanceof Error ? error.message : "Could not synchronize your account data.", "error");
          });
        }, 0);
        else if (event === "SIGNED_OUT") {
          cartSyncGeneration += 1;
          cartSync = null;
          clearLocalCart();
          wishlistRef.current = [];
          setWishlist([]);
          try {
            localStorage.setItem(WISHLIST_KEY, "[]");
          } catch (error) {
            console.error("Could not clear cached wishlist data.", error);
            notify("Your signed-out wishlist could not be cleared from this device.", "error");
          }
        }
      });
      unsubscribe = () => subscription.unsubscribe();
      void supabase.auth.getSession().then(({ data, error }) => {
        if (error) throw error;
        if (data.session) return Promise.all([syncAccountWishlist(), syncAccountCart(data.session.user.id)]);
      }).catch((error: unknown) => {
        console.error("Could not synchronize account data.", error);
        notify(error instanceof Error ? error.message : "Could not synchronize your account data.", "error");
      });
    } else {
      setCatalog(demoProducts);
      setCategories(demoCategories.map((category) => category.name));
      setCatalogError(null);
      setCatalogNotice("Demo catalogue: add your Supabase URL and Publishable Key to load live products.");
      setCatalogReady(true);
    }
    return () => unsubscribe?.();
  }, [notify, persistCart]);

  const commitCart = useCallback((next: CartLine[]) => {
    if (!ready) throw new Error("Your bag is still loading. Please try again.");
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(next));
    } catch {
      throw new Error("Could not save your bag in this browser. Check your storage settings and try again.");
    }
    cartRef.current = next;
    setCart(next);
  }, [ready]);

  const addToCart = useCallback(async (line: CartLine) => {
    const product = catalog.find((item) => item.id === line.productId);
    if (!product) throw new Error("This product is no longer available. Refresh the catalogue and try again.");
    if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new Error("Choose a valid product quantity.");
    const optionError = getProductOptionError(product, line);
    if (optionError) throw new Error(optionError);
    if (product.stock < 1) throw new Error("This product is out of stock.");
    const current = cartRef.current;
    const match = current.find((item) => item.productId === line.productId && item.size === line.size && item.color === line.color);
    const nextQuantity = (match?.quantity ?? 0) + line.quantity;
    if (nextQuantity > 20) throw new Error("You can add up to 20 units of a product.");
    if (nextQuantity > product.stock) throw new Error(`Only ${product.stock} of this product are available.`);
    if (!match && current.length >= 50) throw new Error("Your bag can contain up to 50 different items.");
    const next = match
      ? current.map((item) => item === match ? { ...item, quantity: nextQuantity } : item)
      : [...current, line];
    commitCart(next);
    await persistCart(next);
  }, [catalog, commitCart, persistCart]);

  const removeFromCart = useCallback(async (line: CartLine) => {
    const next = cartRef.current.filter((item) =>
      item.productId !== line.productId || item.size !== line.size || item.color !== line.color);
    commitCart(next);
    await persistCart(next);
  }, [commitCart, persistCart]);

  const setQuantity = useCallback(async (line: CartLine, quantity: number) => {
    const current = cartRef.current;
    if (quantity < 1) {
      const next = current.filter((item) =>
        item.productId !== line.productId || item.size !== line.size || item.color !== line.color);
      commitCart(next);
      await persistCart(next);
      return;
    }
    if (!Number.isInteger(quantity)) throw new Error("Choose a whole-number quantity.");
    const product = catalog.find((item) => item.id === line.productId);
    if (!product) throw new Error("This product is no longer available.");
    if (quantity > 20) throw new Error("You can add up to 20 units of a product.");
    if (quantity > product.stock) throw new Error(`Only ${product.stock} of this product are available.`);
    const next = current.map((item) =>
      item.productId === line.productId && item.size === line.size && item.color === line.color
        ? { ...item, quantity }
        : item);
    commitCart(next);
    await persistCart(next);
  }, [catalog, commitCart, persistCart]);

  const syncWishlist = useCallback(async (productId: string, shouldSave: boolean) => {
    if (!isSupabaseConfigured()) return;
    const { data, error } = await createClient().auth.getSession();
    if (error) throw error;
    if (!data.session) return;
    const response = await fetch("/api/wishlist", {
      method: shouldSave ? "POST" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: productId }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Wishlist sync failed.");
  }, []);

  const toggleWishlist = useCallback(async (productId: string) => {
    if (!catalog.some((product) => product.id === productId)) throw new Error("This product is no longer available.");
    if (wishlistUpdates.current.has(productId)) throw new Error("This wishlist update is already processing.");
    const current = wishlistRef.current;
    const shouldSave = !current.includes(productId);
    const next = shouldSave ? [...current, productId] : current.filter((id) => id !== productId);
    wishlistUpdates.current.add(productId);
    wishlistRef.current = next;
    setWishlist(next);
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
      await syncWishlist(productId, shouldSave);
    } catch (error) {
      wishlistRef.current = current;
      setWishlist(current);
      try {
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(current));
      } catch (storageError) {
        console.error("Could not restore the previous wishlist on this device.", storageError);
      }
      throw error instanceof Error ? error : new Error("Could not update your wishlist.");
    } finally {
      wishlistUpdates.current.delete(productId);
    }
  }, [catalog, syncWishlist]);

  const moveToCart = useCallback(async (productId: string) => {
    const product = catalog.find((item) => item.id === productId);
    if (!product) throw new Error("This product is no longer available.");
    const optionError = getProductOptionError(product, {});
    if (optionError) throw new Error(optionError);
    if (!cartRef.current.some((item) => item.productId === productId)) {
      await addToCart({ productId, quantity: 1 });
    }
    if (wishlistRef.current.includes(productId)) await toggleWishlist(productId);
  }, [addToCart, catalog, toggleWishlist]);

  const clearCart = useCallback(async (sync = true) => {
    if (sync) commitCart([]);
    else {
      cartRef.current = [];
      setCart([]);
      try {
        localStorage.setItem(CART_KEY, "[]");
      } catch (error) {
        console.error("Could not clear the local cart after checkout.", error);
        throw new Error("Your order was placed, but the saved bag could not be cleared from this device.");
      }
    }
    if (sync) await persistCart([]);
  }, [commitCart, persistCart]);
  const catalogValue = useMemo(() => ({ products: catalog, categories, catalogReady, catalogError, catalogNotice }),
    [catalog, categories, catalogReady, catalogError, catalogNotice]);
  const cartValue = useMemo(() => ({ cart, ready }), [cart, ready]);
  const cartActionsValue = useMemo(() => ({ addToCart, removeFromCart, setQuantity, clearCart }),
    [addToCart, removeFromCart, setQuantity, clearCart]);
  const wishlistValue = useMemo(() => ({ wishlist, toggleWishlist, moveToCart }),
    [wishlist, toggleWishlist, moveToCart]);

  return <NotificationsContext.Provider value={notify}>
      <WishlistContext.Provider value={wishlistValue}>
        <CartActionsContext.Provider value={cartActionsValue}>
          <CartContext.Provider value={cartValue}>
            <CatalogContext.Provider value={catalogValue}>
    {children}
    <div className="toast-region" aria-label="Notifications">
      {toasts.map((toast) => {
        const Icon = toast.type === "success" ? CheckCircle2 : toast.type === "error" ? AlertCircle : Info;
        return <div className={`toast toast-${toast.type}`} key={toast.id} role={toast.type === "error" ? "alert" : "status"}>
          <Icon size={18} aria-hidden="true" />
          <span>{toast.message}</span>
          <button type="button" className="toast-dismiss" aria-label="Dismiss notification" onClick={() => dismissToast(toast.id)}><X size={16} /></button>
        </div>;
      })}
    </div>
            </CatalogContext.Provider>
          </CartContext.Provider>
        </CartActionsContext.Provider>
      </WishlistContext.Provider>
  </NotificationsContext.Provider>;
}

export function useCatalogStore() {
  const context = useContext(CatalogContext);
  if (!context) throw new Error("useCatalogStore must be used within StoreProvider");
  return context;
}

export function useCartStore() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCartStore must be used within StoreProvider");
  return context;
}

export function useCartActions() {
  const context = useContext(CartActionsContext);
  if (!context) throw new Error("useCartActions must be used within StoreProvider");
  return context;
}

export function useWishlistStore() {
  const context = useContext(WishlistContext);
  if (!context) throw new Error("useWishlistStore must be used within StoreProvider");
  return context;
}

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context) throw new Error("useNotifications must be used within StoreProvider");
  return context;
}

export function useStore() {
  return {
    ...useCatalogStore(),
    ...useCartStore(),
    ...useCartActions(),
    ...useWishlistStore(),
    notify: useNotifications(),
  };
}
