import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Toaster from "@/components/Toaster";
import "./styles/base.css";
import "./styles/parts.css";
import "./styles/pages.css";

// Anek Latin by Ek Type, Mumbai. One file with every weight and width.
const anek = localFont({ src: "../assets/fonts/AnekLatin.woff2", weight: "100 800", declarations: [{ prop: "font-stretch", value: "75% 125%" }], variable: "--anek", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Guava Kite Beta", template: "%s · Guava Kite Beta" },
  description: "LinkedIn posts for your business: written, designed and posted for you.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#eef3f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
