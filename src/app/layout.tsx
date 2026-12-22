import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/app-shell";
import { RegisterServiceWorker } from "@/components/register-sw";
import "./globals.css";
import "./extra.css";

export const metadata: Metadata = {
  title: "SHOPSEE — Good things, thoughtfully found",
  description: "Discover thoughtful finds for your everyday at SHOPSEE. Shop electronics, fashion, home, beauty and more.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#17211d" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth"><body><AppShell>{children}</AppShell><RegisterServiceWorker /></body></html>;
}