"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, ShoppingBag, Heart, Menu, X, UserRound, PackageSearch, Home, Sparkles } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCartStore, useCatalogStore, useWishlistStore } from "@/components/store-provider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

type ActiveLocation = { category: string; sort: string; tab: string };

export function Header() {
  const { cart } = useCartStore();
  const { wishlist } = useWishlistStore();
  const { categories } = useCatalogStore();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountMenuError, setAccountMenuError] = useState("");
  const [activeLocation, setActiveLocation] = useState<ActiveLocation>({ category: "", sort: "", tab: "" });
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const accountMenuButtonRef = useRef<HTMLButtonElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const updateActiveLocation = useCallback((href?: string) => {
    const url = new URL(href ?? window.location.href, window.location.href);
    setQuery(url.searchParams.get("q") ?? "");
    setActiveLocation({
      category: url.searchParams.get("category") ?? "",
      sort: url.searchParams.get("sort") ?? "",
      tab: url.searchParams.get("tab") ?? "",
    });
  }, []);
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }, []);
  const trackNavigation = useCallback((href: string) => updateActiveLocation(href), [updateActiveLocation]);
  const shopAllActive = pathname === "/products" && !activeLocation.category && activeLocation.sort !== "discount";
  const categoryIsActive = (category: string) => pathname === "/products" && activeLocation.category === category;
  const routeIsActive = (route: string) => pathname === route;

  useEffect(() => {
    const syncLocation = () => updateActiveLocation();
    syncLocation();
    window.addEventListener("popstate", syncLocation);
    return () => window.removeEventListener("popstate", syncLocation);
  }, [pathname, updateActiveLocation]);

  useEffect(() => {
    const focusSearch = () => searchInputRef.current?.focus({ preventScroll: true });
    window.addEventListener("shopsee:focus-search", focusSearch);
    return () => window.removeEventListener("shopsee:focus-search", focusSearch);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Could not check the SHOPSEE sign-in state.", error);
        return;
      }
      setSignedIn(Boolean(data.session));
    }).catch((error: unknown) => console.error("Could not check the SHOPSEE sign-in state.", error));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    closeButtonRef.current?.focus();
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = drawerRef.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!drawerRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [menuOpen, closeMenu]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAccountMenuOpen(false);
      accountMenuButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    setAccountMenuOpen(false);
    setAccountMenuError("");
  }, [pathname]);

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedQuery = query.trim();
    const destination = trimmedQuery ? `/products?q=${encodeURIComponent(trimmedQuery)}` : "/products";
    trackNavigation(destination);
    router.push(destination);
    closeMenu();
  };
  const clearSearch = () => {
    setQuery("");
    searchInputRef.current?.focus();
    if (pathname !== "/products") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("q")) return;
    params.delete("q");
    const search = params.toString();
    router.replace(search ? `/products?${search}` : "/products");
  };
  const logout = async () => {
    setAccountMenuError("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      setAccountMenuOpen(false);
      router.replace("/login");
      router.refresh();
    } catch (cause) {
      setAccountMenuError(cause instanceof Error ? cause.message : "Could not sign out.");
    }
  };

  return (
    <>
      <div className="announcement">A little something for your everyday <span>— free delivery over ₹1,999</span></div>
      <header className="site-header">
        <div className="header-main container">
          <button ref={menuButtonRef} className="mobile-menu icon-button" type="button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="shopsee-navigation-drawer">{menuOpen ? <X /> : <Menu />}</button>
          <Link className="brand" href="/" aria-label="SHOPSEE home" onClick={() => trackNavigation("/")}><span className="brand-mark">s</span>shopsee<span className="brand-dot">.</span></Link>
          <form className="search-form" role="search" onSubmit={submitSearch}>
            <Search className="search-leading-icon" size={19} aria-hidden="true" />
            <input ref={searchInputRef} aria-label="Search products" placeholder="Search for anything lovely..." value={query} onChange={(event) => setQuery(event.target.value)} />
            {query && <button className="search-clear" type="button" aria-label="Clear search" title="Clear search" onClick={clearSearch}><X size={17} aria-hidden="true" /></button>}
            <button className="search-submit" type="submit" aria-label="Search" title="Search"><Search size={17} aria-hidden="true" /><span className="sr-only">Search</span></button>
          </form>
          <div className="header-actions">
            <a href="/account?tab=profile" className="header-link mobile-profile" aria-label="My profile"><UserRound size={20} aria-hidden="true" /></a>
            {signedIn && <div className="account-dropdown" ref={accountMenuRef}>
              <button ref={accountMenuButtonRef} type="button" className={`header-link account-dropdown-trigger ${routeIsActive("/account") ? "is-active" : ""}`} aria-label="Account options" aria-expanded={accountMenuOpen} aria-controls={accountMenuOpen ? "shopsee-account-menu" : undefined} onClick={() => setAccountMenuOpen((open) => !open)}><UserRound size={20} aria-hidden="true" /><span>Account</span></button>
              {accountMenuOpen && <nav className="account-dropdown-panel" id="shopsee-account-menu" aria-label="Account options">
                <Link href="/account?tab=profile" onClick={() => { trackNavigation("/account?tab=profile"); setAccountMenuOpen(false); }}>My Profile</Link>
                <Link href="/account?tab=orders" onClick={() => { trackNavigation("/account?tab=orders"); setAccountMenuOpen(false); }}>My Orders</Link>
                <Link href="/account?tab=addresses" onClick={() => { trackNavigation("/account?tab=addresses"); setAccountMenuOpen(false); }}>My Addresses</Link>
                <button type="button" onClick={() => void logout()}>Logout</button>
                {accountMenuError && <p className="account-dropdown-error" role="alert">{accountMenuError}</p>}
              </nav>}
            </div>}
            <Link href="/wishlist" className={`header-link action-with-count ${routeIsActive("/wishlist") ? "is-active" : ""}`} aria-label={`Saved items${wishlist.length ? `, ${wishlist.length} saved` : ""}`} aria-current={routeIsActive("/wishlist") ? "page" : undefined} onClick={() => trackNavigation("/wishlist")}><Heart size={20} aria-hidden="true" /><span>Saved</span>{wishlist.length > 0 && <b>{wishlist.length}</b>}</Link>
            <Link href="/cart" className={`header-link action-with-count ${routeIsActive("/cart") ? "is-active" : ""}`} aria-label={`Shopping bag${cart.length ? `, ${cart.reduce((sum, item) => sum + item.quantity, 0)} items` : ""}`} aria-current={routeIsActive("/cart") ? "page" : undefined} onClick={() => trackNavigation("/cart")}><ShoppingBag size={20} aria-hidden="true" /><span>Bag</span>{cart.length > 0 && <b>{cart.reduce((sum, item) => sum + item.quantity, 0)}</b>}</Link>
          </div>
        </div>
        <nav className="category-nav" aria-label="Main navigation">
          <div className="container category-nav-inner">
            <Link href="/products" className={shopAllActive ? "is-active" : ""} aria-current={shopAllActive ? "page" : undefined} onClick={() => trackNavigation("/products")}>Shop all</Link>
            {categories.map((category) => {
              const href = `/products?category=${encodeURIComponent(category)}`;
              const active = categoryIsActive(category);
              return <Link href={href} key={category} className={active ? "is-active" : ""} aria-current={active ? "page" : undefined} onClick={() => trackNavigation(href)}>{category}</Link>;
            })}
            <Link href="/products?sort=discount" className={`nav-offer ${pathname === "/products" && activeLocation.sort === "discount" ? "is-active" : ""}`} aria-current={pathname === "/products" && activeLocation.sort === "discount" ? "page" : undefined} onClick={() => trackNavigation("/products?sort=discount")}>Offers <Sparkles size={13} aria-hidden="true" /></Link>
          </div>
        </nav>
        {menuOpen && <>
          <button type="button" className="navigation-backdrop" aria-label="Close navigation menu" onClick={closeMenu} />
          <aside ref={drawerRef} className="navigation-drawer" id="shopsee-navigation-drawer" role="dialog" aria-modal="true" aria-label="SHOPSEE navigation">
            <div className="drawer-heading"><strong>Menu</strong><button ref={closeButtonRef} type="button" className="icon-button" aria-label="Close menu" onClick={closeMenu}><X size={19} /></button></div>
            <nav className="drawer-links" aria-label="Store navigation">
              <Link href="/" className={routeIsActive("/") ? "is-active" : ""} aria-current={routeIsActive("/") ? "page" : undefined} onClick={() => { trackNavigation("/"); closeMenu(); }}><Home size={17} />Home</Link>
              <Link href="/products" className={shopAllActive ? "is-active" : ""} aria-current={shopAllActive ? "page" : undefined} onClick={() => { trackNavigation("/products"); closeMenu(); }}><PackageSearch size={17} />Shop all</Link>
              {signedIn ? <>
                <Link href="/account" className={routeIsActive("/account") && activeLocation.tab !== "orders" ? "is-active" : ""} aria-current={routeIsActive("/account") && activeLocation.tab !== "orders" ? "page" : undefined} onClick={() => { trackNavigation("/account"); closeMenu(); }}><UserRound size={17} />Profile</Link>
                <Link href="/account?tab=orders" className={routeIsActive("/account") && activeLocation.tab === "orders" ? "is-active" : ""} aria-current={routeIsActive("/account") && activeLocation.tab === "orders" ? "page" : undefined} onClick={() => { trackNavigation("/account?tab=orders"); closeMenu(); }}><PackageSearch size={17} />My orders</Link>
              </> : <>
                <Link href="/login" className={routeIsActive("/login") ? "is-active" : ""} aria-current={routeIsActive("/login") ? "page" : undefined} onClick={() => { trackNavigation("/login"); closeMenu(); }}><UserRound size={17} />Login</Link>
                <Link href="/signup" className={routeIsActive("/signup") ? "is-active" : ""} aria-current={routeIsActive("/signup") ? "page" : undefined} onClick={() => { trackNavigation("/signup"); closeMenu(); }}>Create account</Link>
              </>}
              <Link href="/wishlist" className={routeIsActive("/wishlist") ? "is-active" : ""} aria-current={routeIsActive("/wishlist") ? "page" : undefined} onClick={() => { trackNavigation("/wishlist"); closeMenu(); }}><Heart size={17} />Wishlist{wishlist.length > 0 && <span className="drawer-count">{wishlist.length}</span>}</Link>
              <Link href="/cart" className={routeIsActive("/cart") ? "is-active" : ""} aria-current={routeIsActive("/cart") ? "page" : undefined} onClick={() => { trackNavigation("/cart"); closeMenu(); }}><ShoppingBag size={17} />Cart{cart.length > 0 && <span className="drawer-count">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>}</Link>
            </nav>
            <div className="drawer-categories">
              <p className="eyebrow">Categories</p>
              {categories.map((category) => {
                const href = `/products?category=${encodeURIComponent(category)}`;
                const active = categoryIsActive(category);
                return <Link href={href} key={category} className={active ? "is-active" : ""} aria-current={active ? "page" : undefined} onClick={() => { trackNavigation(href); closeMenu(); }}>{category}</Link>;
              })}
            </div>
          </aside>
        </>}
      </header>
    </>
  );
}
