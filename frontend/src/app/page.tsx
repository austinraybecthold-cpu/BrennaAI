"use client";

import { useEffect, useState } from "react";
import { BusinessOsWorkspace } from "../components/BusinessOsWorkspace";
import { MarketWorkspace } from "../components/MarketWorkspace";
import { TreasuryWorkspace } from "../components/TreasuryWorkspace";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";

type ActiveProduct = "market" | "treasury" | "business_os";

const PRODUCTS: { key: ActiveProduct; label: string }[] = [
  { key: "business_os", label: publicSiteCopy.products.businessOs.name },
  { key: "market", label: publicSiteCopy.products.marketIntelligence.name },
  { key: "treasury", label: publicSiteCopy.products.businessTreasury.name },
];

export default function HomePage() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [product, setProduct] = useState<ActiveProduct>("market");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<"connecting" | "connected" | "offline">("connecting");
  const [activeLoopStep, setActiveLoopStep] = useState<string>("detect");
  const [subs, setSubs] = useState<Record<ActiveProduct, boolean>>({
    business_os: true,
    market: true,
    treasury: true,
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    apiFetch<{ authenticated: boolean; token: string }>("/api/v1/platform/demo/bootstrap", { method: "POST" }).then(
      (res) => {
        if (res.ok && res.data?.token) {
          setToken(res.data.token);
          setApiStatus("connected");
        } else {
          setApiStatus("offline");
        }
      },
    );
  }, []);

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

  async function toggleSubscription(key: ActiveProduct) {
    const next = !subs[key];
    setSubs((prev) => ({ ...prev, [key]: next }));
    if (token) {
      await apiFetch(`/api/v1/platform/demo/toggle-subscription?product=${key}&active=${next}`, { method: "POST" }, token);
    }
  }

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
            <span
              className={`rounded border border-hairline px-2 py-0.5 font-mono text-type-xs ${
                apiStatus === "connected"
                  ? "border-verified-border bg-verified-surface text-verified"
                  : "border-pending-border bg-pending-surface text-pending"
              }`}
            >
              API: {apiStatus}
            </span>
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

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Executive "What Needs Attention Next" + Closed-Loop Ribbon */}
        <section className="rounded border border-hairline border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-type-xs font-semibold uppercase tracking-wider text-muted">
              Closed-Loop Authority
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {publicSiteCopy.closedLoop.steps.map((step, idx) => (
                <span key={step} className="flex items-center gap-1.5">
                  <span
                    className={`rounded border border-hairline px-2 py-0.5 font-mono text-type-xs ${
                      activeLoopStep === step
                        ? "border-accent-emerald bg-verified-surface text-verified"
                        : "border-line bg-raised text-muted"
                    }`}
                  >
                    {step}
                  </span>
                  {idx < publicSiteCopy.closedLoop.steps.length - 1 && (
                    <span className="text-type-xs text-muted">→</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-2 border-t border-hairline border-line pt-3 text-type-xs md:grid-cols-3">
            <button
              type="button"
              onClick={() => setProduct("market")}
              className="rounded border border-hairline border-line bg-raised p-2.5 text-left hover:border-accent-emerald"
            >
              <span className="font-mono text-accent-champagne">NEXT · CRYPTO DESK:</span>{" "}
              Run BTC-USD cost-aware replay &amp; stream 4-role War Room
            </button>
            <button
              type="button"
              onClick={() => setProduct("treasury")}
              className="rounded border border-hairline border-line bg-raised p-2.5 text-left hover:border-accent-emerald"
            >
              <span className="font-mono text-accent-champagne">NEXT · TREASURY:</span>{" "}
              Test depeg stress twin &amp; settle local TEST_USDC_6DEC intent
            </button>
            <button
              type="button"
              onClick={() => setProduct("business_os")}
              className="rounded border border-hairline border-line bg-raised p-2.5 text-left hover:border-accent-emerald"
            >
              <span className="font-mono text-accent-champagne">NEXT · BUSINESS OS:</span>{" "}
              Scan PrairieLink CSV &amp; emit verified ActionRequest receipt
            </button>
          </div>
        </section>

        <section className="rounded border border-hairline border-line bg-surface p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-title font-semibold">{current.label}</h1>
            <span
              className={`rounded border border-hairline px-2 py-0.5 text-type-xs ${
                subs[product]
                  ? "border-verified-border bg-verified-surface text-verified"
                  : "border-denied-border bg-denied-surface text-denied"
              }`}
            >
              {subs[product] ? "Subscribed · Local Sandbox" : "Unsubscribed (API Returns 403)"}
            </span>
          </div>
          {product === "business_os" && <BusinessOsWorkspace token={token} onLoopStep={setActiveLoopStep} />}
          {product === "market" && <MarketWorkspace token={token} onLoopStep={setActiveLoopStep} />}
          {product === "treasury" && <TreasuryWorkspace token={token} onLoopStep={setActiveLoopStep} />}
        </section>

        {/* Independent 3-Product Subscription Matrix */}
        <section className="grid gap-4 md:grid-cols-3">
          {(
            [
              ["market", publicSiteCopy.products.marketIntelligence],
              ["treasury", publicSiteCopy.products.businessTreasury],
              ["business_os", publicSiteCopy.products.businessOs],
            ] as const
          ).map(([key, card]) => (
            <div key={key} className="rounded border border-hairline border-line bg-surface p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{card.name}</h2>
                <span className="font-mono text-type-sm text-accent-emerald">{card.testPrice}</span>
              </div>
              <p className="mt-2 text-type-sm text-muted">{card.description}</p>
              <p className="mt-3 text-type-xs text-muted">{card.scope}</p>
              <button
                type="button"
                onClick={() => toggleSubscription(key)}
                className={`mt-4 w-full rounded border border-hairline px-3 py-1.5 text-type-xs font-medium ${
                  subs[key]
                    ? "border-verified-border bg-verified-surface text-verified"
                    : "border-control bg-raised text-ink"
                }`}
              >
                {subs[key] ? "Active in Sandbox (Click to Cancel)" : "Canceled (Click to Subscribe)"}
              </button>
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
