import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BrennaAI — Closed-Loop Authority",
  description: "Three standalone products. One auditable platform.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body className="min-h-screen bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
