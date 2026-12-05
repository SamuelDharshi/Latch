import "./globals.css";
import type { Metadata, Viewport } from "next";
import { fontVars } from "./fonts";
import { Navbar } from "@/components/Navbar";
import { TestnetBanner } from "@/components/TestnetBanner";
import { Pretendard } from "@/components/Pretendard";

export const metadata: Metadata = { title: "Latch: lock today's price", description: "An underwriting agent that locks a price for a small fee and pays the difference if it moves against you. Hedera testnet." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#e9dcc8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body className="min-h-screen antialiased">
        <TestnetBanner />
        <Navbar />
        <main>{children}</main>
        <Pretendard />
      </body>
    </html>
  );
}
