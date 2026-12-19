"use client";

import { usePathname } from "next/navigation";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { StoreProvider } from "@/components/store-provider";

const authRoutes = new Set(["/login", "/signup", "/forgot-password", "/reset-password"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (authRoutes.has(pathname)) return <main className="auth-main">{children}</main>;

  return <StoreProvider><Header /><main>{children}</main><Footer /></StoreProvider>;
}
