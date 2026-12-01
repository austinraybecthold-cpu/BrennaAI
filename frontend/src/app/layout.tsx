import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BrennaAI — Institutional Autonomous Authority",
  description: "Closed-loop crypto spot intelligence, segregated treasury controls, and autonomous business operations.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased selection:bg-accent-emerald/25 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
