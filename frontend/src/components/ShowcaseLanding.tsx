"use client";

import { publicSiteCopy } from "../content/publicSiteCopy";

type ActiveView = "overview" | "market" | "treasury" | "business_os";
type ProductKey = "market" | "treasury" | "business_os";

interface QuoteData {
  products: string[];
  subtotal_usd?: string;
  discount_percent?: number;
  total_usd?: string;
  monthly_total_usd?: string;
}

interface Props {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onLaunchApp: (view: ActiveView) => void;
  onOpenAuth: () => void;
  subs: Record<ProductKey, boolean>;
  onToggleSub: (key: ProductKey) => void;
  quote: QuoteData | null;
}

export function ShowcaseLanding({
  theme,
  onToggleTheme,
  onLaunchApp,
  onOpenAuth,
  subs,
  onToggleSub,
  quote,
}: Props) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Clean Minimal Top Navigation (Brex / Sunlink style) */}
      <header className="sticky top-0 z-30 border-b border-hairline border-line/70 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-8">
            <span className="flex items-center gap-2.5 font-mono text-type-sm font-bold tracking-[0.2em] text-ink">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent-emerald shadow-[0_0_12px_rgb(var(--color-emerald))]" />
              BRENNAAI
            </span>
            <nav className="hidden items-center gap-6 text-type-sm text-muted md:flex">
              <a href="#crypto-desk" className="transition hover:text-ink">
                Crypto Intelligence
              </a>
              <a href="#treasury" className="transition hover:text-ink">
                Business Treasury
              </a>
              <a href="#business-os" className="transition hover:text-ink">
                Business OS
              </a>
              <a href="#pricing" className="transition hover:text-ink">
                Pricing
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleTheme}
              className="rounded-full border border-hairline border-line bg-surface px-3.5 py-1.5 text-type-xs font-medium text-muted transition hover:text-ink"
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden rounded-full px-3.5 py-1.5 text-type-sm font-medium text-muted transition hover:text-ink sm:inline-block"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onLaunchApp("market")}
              className="rounded-full bg-accent-emerald px-5 py-2 text-type-xs font-semibold text-canvas shadow-lg transition hover:opacity-90"
            >
              Launch Live Platform
            </button>
          </div>
        </div>
      </header>

      {/* Split Flagship Hero */}
      <section className="relative overflow-hidden border-b border-hairline border-line/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-96 max-w-5xl rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgb(var(--color-emerald) / 0.14) 0%, rgb(var(--color-champagne) / 0.06) 50%, transparent 75%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-24">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-hairline border-accent-champagne/40 bg-surface/90 px-3.5 py-1 text-type-xs font-medium text-accent-champagne">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-champagne" />
              Closed-Loop Autonomous Authority
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
              The operating system for{" "}
              <span className="text-accent-emerald">verifiable</span> crypto, treasury &amp; ops.
            </h1>
            <p className="max-w-xl text-body text-muted">
              Make every high-stakes decision with an unbreakable record. Spot-only crypto research, segregated digital treasury vaults, and 7-stage business automation — governed by policy digests and cryptographic receipts.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onLaunchApp("market")}
                className="rounded-full bg-accent-emerald px-6 py-3 text-type-sm font-semibold text-canvas shadow-lg transition hover:opacity-90"
              >
                Explore Live Platform →
              </button>
              <button
                type="button"
                onClick={() => onLaunchApp("overview")}
                className="rounded-full border border-hairline border-control bg-surface px-6 py-3 text-type-sm font-semibold text-ink transition hover:border-accent-champagne"
              >
                Open Executive Cockpit
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-3 text-type-xs text-muted">
              <span>✓ 1x Spot-Only Guardrail</span>
              <span>✓ Segregated USDC Vaults</span>
              <span>✓ 4-Bot Live AI War Rooms</span>
            </div>
          </div>

          {/* Floating High-Elevation Live Preview Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-hairline border-line bg-surface/95 p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-hairline border-line pb-4">
                <div>
                  <div className="text-type-xs uppercase tracking-wider text-muted">Live Institutional Snapshot</div>
                  <div className="mt-0.5 font-mono text-title font-semibold text-ink tabular-nums">$100,000.00 Paper Desk</div>
                </div>
                <span className="rounded-full border border-hairline border-verified-border bg-verified-surface px-3 py-1 font-mono text-type-xs text-verified">
                  ● Policy Verified
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
                <div className="rounded-xl border border-hairline border-line bg-raised p-3.5">
                  <div className="text-[11px] text-muted">BTC-USD Spot</div>
                  <div className="mt-1 text-type-sm font-semibold text-ink">$96,420</div>
                  <div className="mt-0.5 text-[11px] text-accent-emerald">+2.84% (24h)</div>
                </div>
                <div className="rounded-xl border border-hairline border-line bg-raised p-3.5">
                  <div className="text-[11px] text-muted">ETH-USD Spot</div>
                  <div className="mt-1 text-type-sm font-semibold text-ink">$3,485</div>
                  <div className="mt-0.5 text-[11px] text-accent-emerald">+1.62% (24h)</div>
                </div>
                <div className="rounded-xl border border-hairline border-line bg-raised p-3.5">
                  <div className="text-[11px] text-muted">SOL-USD Spot</div>
                  <div className="mt-1 text-type-sm font-semibold text-ink">$218.40</div>
                  <div className="mt-0.5 text-[11px] text-accent-emerald">+4.15% (24h)</div>
                </div>
              </div>

              <div className="rounded-xl border border-hairline border-line bg-raised p-4 space-y-2.5">
                <div className="flex items-center justify-between text-type-xs">
                  <span className="font-medium text-ink">AI War Room Consensus → Governed Action</span>
                  <span className="font-mono text-accent-champagne">Turn 4/4</span>
                </div>
                <p className="text-type-xs text-muted">
                  “Constructive spot liquidity on BTC-USD with low VPIN (0.25). Recommend 1x spot-only paper allocation backed by OS7 cryptographic receipt.”
                </p>
              </div>

              <div className="flex items-center justify-between pt-1 text-type-xs">
                <span className="text-muted">Segregated Treasury: 1,510 TEST_USDC_6DEC</span>
                <button
                  type="button"
                  onClick={() => onLaunchApp("market")}
                  className="font-semibold text-accent-emerald hover:underline"
                >
                  Open Interactive Terminal →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bold Typography Proof Metrics */}
      <section className="border-b border-hairline border-line/60 bg-surface/50">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="font-mono text-3xl font-semibold text-ink tabular-nums">9 Stages</div>
            <div className="mt-1 text-type-sm text-muted">Closed-loop governance from detection to verified recovery.</div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold text-accent-emerald tabular-nums">6 Spot Pairs</div>
            <div className="mt-1 text-type-sm text-muted">BTC, ETH, SOL, AVAX, LINK &amp; SUI with strict 1x spot rules.</div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold text-accent-champagne tabular-nums">3 Vaults</div>
            <div className="mt-1 text-type-sm text-muted">Operating, Milestone Escrow &amp; Reserve strictly segregated.</div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold text-ink tabular-nums">100% Auditable</div>
            <div className="mt-1 text-type-sm text-muted">Every AI consensus binds to a SHA-256 receipt &amp; memory ACL.</div>
          </div>
        </div>
      </section>

      {/* 3 Flagship Product Showcase Pillars */}
      <div className="mx-auto max-w-7xl space-y-24 px-6 py-20">
        {/* Pillar 1: Crypto Market Intelligence */}
        <section id="crypto-desk" className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <span className="font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              01 · Crypto Spot Intelligence
            </span>
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Institutional crypto research without the leverage blowups.
            </h2>
            <p className="text-body text-muted">
              Screen 6 major spot pairs, inspect real-time Order Flow Imbalance (OFI) and VPIN toxicity, validate Point-in-Time signals without lookahead bias, and watch 4 AI specialists debate before staging a 1x spot paper order.
            </p>
            <button
              type="button"
              onClick={() => onLaunchApp("market")}
              className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-5 py-2.5 text-type-xs font-semibold text-verified transition hover:opacity-90"
            >
              Launch Crypto Spot Desk →
            </button>
          </div>
          <div className="rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3 font-mono text-type-xs tabular-nums">
              <div className="rounded-xl bg-raised p-4">
                <div className="text-muted">Cost-Aware Replay</div>
                <div className="mt-1 text-type-sm font-semibold text-accent-emerald">+1.85% Net</div>
                <div className="mt-1 text-[11px] text-muted">5 bps fee · 2 bps slip</div>
              </div>
              <div className="rounded-xl bg-raised p-4">
                <div className="text-muted">ML Walk-Forward</div>
                <div className="mt-1 text-type-sm font-semibold text-ink">Zero Leakage</div>
                <div className="mt-1 text-[11px] text-muted">Chronological split</div>
              </div>
              <div className="rounded-xl bg-raised p-4">
                <div className="text-muted">Execution Guard</div>
                <div className="mt-1 text-type-sm font-semibold text-accent-champagne">Kill-Switch Ready</div>
                <div className="mt-1 text-[11px] text-muted">Derivatives blocked</div>
              </div>
            </div>
          </div>
        </section>

        {/* Pillar 2: Business Treasury */}
        <section id="treasury" className="grid items-center gap-12 lg:grid-cols-12">
          <div className="order-2 rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl lg:order-1 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3 font-mono text-type-xs tabular-nums">
              <div className="rounded-xl bg-raised p-4">
                <div className="text-muted">Operating Vault</div>
                <div className="mt-1 text-type-sm font-semibold text-ink">1,000.00 USDC</div>
                <div className="mt-1 text-[11px] text-accent-emerald">66.2% Liquidity</div>
              </div>
              <div className="rounded-xl bg-raised p-4">
                <div className="text-muted">Reserve Buffer</div>
                <div className="mt-1 text-type-sm font-semibold text-accent-champagne">500.00 USDC</div>
                <div className="mt-1 text-[11px] text-muted">33.1% Ring-fenced</div>
              </div>
              <div className="rounded-xl bg-raised p-4">
                <div className="text-muted">Stress Scenarios</div>
                <div className="mt-1 text-type-sm font-semibold text-verified">Depeg · Reorg · RPC</div>
                <div className="mt-1 text-[11px] text-muted">18.30x Coverage</div>
              </div>
            </div>
          </div>
          <div className="order-1 space-y-5 lg:order-2 lg:col-span-5">
            <span className="font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              02 · Business Treasury
            </span>
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Segregated liquidity engineered for stress events.
            </h2>
            <p className="text-body text-muted">
              Separate operating capital, milestone escrow liabilities, and reserve buffers. Simulate stablecoin depegs, RPC outages, and chain reorgs cleanly before moving a single unit of value.
            </p>
            <button
              type="button"
              onClick={() => onLaunchApp("treasury")}
              className="rounded-full border border-hairline border-control bg-surface px-5 py-2.5 text-type-xs font-semibold text-ink transition hover:border-accent-champagne"
            >
              Inspect Business Treasury →
            </button>
          </div>
        </section>

        {/* Pillar 3: Business OS */}
        <section id="business-os" className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <span className="font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              03 · 7-Stage Business OS
            </span>
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Turn missed follow-ups into governed, verifiable execution.
            </h2>
            <p className="text-body text-muted">
              Run all 7 stages — from operational scanning (OS1), break-even modeling (OS2), declarative apps (OS3), continuity SPOF graphs (OS4), 3-org consent portals (OS5), private buying co-ops (OS6), to cryptographic receipts (OS7).
            </p>
            <button
              type="button"
              onClick={() => onLaunchApp("business_os")}
              className="rounded-full border border-hairline border-control bg-surface px-5 py-2.5 text-type-xs font-semibold text-ink transition hover:border-accent-emerald"
            >
              Open Business OS Suite →
            </button>
          </div>
          <div className="rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl lg:col-span-7">
            <div className="grid grid-cols-2 gap-2.5 font-mono text-type-xs sm:grid-cols-4">
              {["OS1 Scan", "OS2 Break-Even", "OS3 Declarative", "OS4 SPOF Map", "OS5 3-Org Matrix", "OS6 Co-Op", "OS7 Receipts", "4-Bot War Room"].map(
                (label) => (
                  <div key={label} className="rounded-xl border border-hairline border-line bg-raised p-3 text-center text-ink">
                    {label}
                  </div>
                ),
              )}
            </div>
          </div>
        </section>

        {/* Modular Pricing & Live Bundle Quote */}
        <section id="pricing" className="rounded-2xl border border-hairline border-line bg-surface p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline border-line pb-5">
            <div>
              <h2 className="text-2xl font-semibold text-ink">Modular Enterprise Licensing</h2>
              <p className="mt-1 text-type-sm text-muted">
                Start with any single product or combine all three for an automatic 10% bundle discount.
              </p>
            </div>
            {quote && (
              <div className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-4 py-2 font-mono text-type-sm font-semibold text-verified tabular-nums">
                Selected Total: ${quote.total_usd ?? quote.monthly_total_usd ?? "0.00"}/mo
                {quote.discount_percent ? ` · ${quote.discount_percent}% Bundle Discount` : ""}
              </div>
            )}
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {(
              [
                ["market", publicSiteCopy.products.marketIntelligence],
                ["treasury", publicSiteCopy.products.businessTreasury],
                ["business_os", publicSiteCopy.products.businessOs],
              ] as const
            ).map(([key, card]) => (
              <div key={key} className="flex flex-col justify-between rounded-xl border border-hairline border-line bg-raised p-6">
                <div>
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-lg font-semibold text-ink">{card.name}</h3>
                    <span className="font-mono text-lg font-semibold text-accent-emerald">{card.testPrice}</span>
                  </div>
                  <p className="mt-3 text-type-sm text-muted">{card.description}</p>
                  <p className="mt-3 text-type-xs text-muted">{card.scope}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleSub(key)}
                  className={`mt-6 w-full rounded-full border border-hairline px-4 py-2 text-type-xs font-semibold transition ${
                    subs[key]
                      ? "border-verified-border bg-verified-surface text-verified"
                      : "border-control bg-surface text-ink"
                  }`}
                >
                  {subs[key] ? "Included in Bundle (Click to Remove)" : "Add to Bundle"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Institutional Footer */}
      <footer className="border-t border-hairline border-line/60 bg-surface/40 px-6 py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-type-xs text-muted">
          <span className="font-mono font-semibold tracking-widest text-ink">BRENNAAI</span>
          <span>Closed-Loop Autonomous Authority · Local Simulation &amp; Audit-Verified Sandbox</span>
        </div>
      </footer>
    </div>
  );
}
