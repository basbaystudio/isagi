import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/toast";

export const metadata: Metadata = {
  title: { default: "ISAGI — Türkiye'nin Güvenilir B2B Tedarik Platformu", template: "%s · ISAGI" },
  description: "Alıcı firmaları doğrulanmış üretici, toptancı ve tedarikçilerle buluşturan B2B tedarik platformu.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1f3a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
