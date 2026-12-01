"use client";

import { useEffect, useState } from "react";
import { BusinessOsWorkspace } from "../components/BusinessOsWorkspace";
import { MarketWorkspace } from "../components/MarketWorkspace";
import { TreasuryWorkspace } from "../components/TreasuryWorkspace";
import { publicSiteCopy } from "../content/publicSiteCopy";

type ActiveProduct = "market" | "treasury" | "business_os";

const PRODUCTS: { key: ActiveProduct; label: string; scope: string }[] = [
  { key: "business_os", label: publicSiteCopy.products.businessOs.name, scope: publicSiteCopy.products.businessOs.scope },
  { key: "market", label: publicSiteCopy.products.marketIntelligence.name, scope: publicSiteCopy.products.marketIntelligence.scope },
  { key: "treasury", label: publicSiteCopy.products.businessTreasury.name, scope: publicSiteCopy.products.businessTreasury.scope },
];

export default function HomePage() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [product, setProduct] = useState<ActiveProduct>("business_os");
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const current = PRODUCTS.find((p) => p.key === product) ?? PRODUCTS[0];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-hairline border-line bg-surface px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-mono text-type-sm font-semibold tracking-wider text-accent-champagne">
              BRENNAAI
            </span>
            <nav aria-label="Product switcher" className="flex flex-wrap gap-2">
              {PRODUCTS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setProduct(p.key)}
                  className={`rounded border border-hairline px-3 py-1 text-type-sm transition ${
                    product === p.key
                      ? "border-accent-emerald bg-raised text-ink"
                      : "border-line bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="rounded border border-hairline border-control bg-raised px-3 py-1 text-type-xs text-muted hover:text-ink"
            >
              Command Palette (Ctrl+K)
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="rounded border border-hairline border-control bg-surface px-3 py-1 text-type-xs text-ink"
            >
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <section className="rounded border border-hairline border-line bg-surface p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-title font-semibold">{current.label}</h1>
            <span className="rounded border border-hairline border-pending-border bg-pending-surface px-2 py-0.5 text-type-xs text-pending">
              {publicSiteCopy.statusLabels.pending} · Local Sandbox
            </span>
          </div>
          {product === "business_os" && <BusinessOsWorkspace />}
          {product === "market" && <MarketWorkspace />}
          {product === "treasury" && <TreasuryWorkspace />}
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {Object.entries(publicSiteCopy.products).map(([id, card]) => (
            <div key={id} className="rounded border border-hairline border-line bg-surface p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{card.name}</h2>
                <span className="font-mono text-type-sm text-accent-emerald">{card.testPrice}</span>
              </div>
              <p className="mt-2 text-type-sm text-muted">{card.description}</p>
              <p className="mt-3 text-type-xs text-muted">{card.scope}</p>
            </div>
          ))}
        </section>
      </main>

      {paletteOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24">
          <div className="w-full max-w-lg rounded border border-hairline border-line bg-surface p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-2">
              <span className="text-type-sm font-medium">Switch Product Workspace</span>
              <button type="button" onClick={() => setPaletteOpen(false)} className="text-type-xs text-muted">
                Esc
              </button>
            </div>
            <div className="mt-3 space-y-1">
              {PRODUCTS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setProduct(p.key);
                    setPaletteOpen(false);
                  }}
                  className="block w-full rounded px-3 py-2 text-left text-type-sm hover:bg-raised"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
