"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Heart, House, LayoutGrid, Search, Package } from "lucide-react";
import { useEffect, useState } from "react";
import { useWishlistStore } from "@/components/store-provider";

export function MobileBottomNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const { wishlist } = useWishlistStore();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [pathname]);

  const openSearch = () => {
    if (pathname !== "/products") router.push("/products");
    window.dispatchEvent(new Event("shopsee:focus-search"));
  };
  const cls = (active: boolean) => `mobile-bottom-nav-item${active ? " is-active" : ""}`;

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      <Link href="/" className={cls(pathname === "/")}>
        <House size={21} strokeWidth={1.8} aria-hidden="true" />
        <span>Home</span>
      </Link>
      <Link href="/#categories" className={cls(pathname === "/" && hash === "#categories")}>
        <LayoutGrid size={21} strokeWidth={1.8} aria-hidden="true" />
        <span>Categories</span>
      </Link>
      <button type="button" className={cls(pathname === "/products")} onClick={openSearch}>
        <Search size={21} strokeWidth={1.8} aria-hidden="true" />
        <span>Search</span>
      </button>
      <Link href="/wishlist" className={cls(pathname === "/wishlist")}>
        <span className="mobile-bottom-nav-icon">
          <Heart size={21} strokeWidth={1.8} aria-hidden="true" />
          {wishlist.length > 0 && <span className="mobile-bottom-nav-count">{wishlist.length > 99 ? "99+" : wishlist.length}</span>}
        </span>
        <span>Wishlist</span>
      </Link>
      <a href="/account?tab=orders" className={cls(pathname === "/account")}>
        <Package size={21} strokeWidth={1.8} aria-hidden="true" />
        <span>Orders</span>
      </a>
    </nav>
  );
}