import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import "./globals.css";
import "./extra.css";

export const metadata: Metadata = {
  title: "SHOPSEE — Good things, thoughtfully found",
  description: "Discover thoughtful finds for your everyday at SHOPSEE. Shop electronics, fashion, home, beauty and more.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth"><body><AppShell>{children}</AppShell></body></html>;
}
