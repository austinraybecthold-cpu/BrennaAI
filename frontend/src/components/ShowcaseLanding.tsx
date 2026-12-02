"use client";

import { useEffect, useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import {
  ArrowRightIcon,
  BrennaLogoMark,
  ChartCandleIcon,
  CheckCircleIcon,
  CryptoTokenIcon,
  LayersIcon,
  MoonIcon,
  PlayIcon,
  ShieldCheckIcon,
  SunIcon,
  VaultIcon,
} from "./Icons";

type ActiveView = "overview" | "market" | "research33" | "treasury" | "business_os";
type ProductKey = "market" | "treasury" | "business_os";

interface QuoteData {
  products: string[];
  subtotal_usd?: string;
  discount_percent?: number;
  total_usd?: string;
  monthly_total_usd?: string;
}

import type { LegalTab } from "./LegalDisclosuresModal";

interface Props {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onLaunchApp: (view: ActiveView) => void;
  onStartTour: () => void;
  onOpenAuth: () => void;
  onOpenLegal?: (tab?: LegalTab) => void;
  subs: Record<ProductKey, boolean>;
  onToggleSub: (key: ProductKey) => void;
  quote: QuoteData | null;
}

const HERO_ASSETS = [
  {
    symbol: "BTC-USD",
    name: "Bitcoin",
    price: 96420.5,
    delta: "+2.84%",
    spread: "1.2 bps",
    vpin: "0.25",
    points: [93750, 94210, 94890, 94520, 95380, 95910, 96420.5],
  },
  {
    symbol: "ETH-USD",
    name: "Ethereum",
    price: 3485.2,
    delta: "+1.62%",
    spread: "1.8 bps",
    vpin: "0.34",
    points: [3428, 3440, 3415, 3452, 3468, 3474, 3485.2],
  },
  {
    symbol: "SOL-USD",
    name: "Solana",
    price: 218.4,
    delta: "+4.15%",
    spread: "2.9 bps",
    vpin: "0.31",
    points: [209.7, 211.2, 213.4, 212.8, 215.1, 216.9, 218.4],
  },
] as const;

const HERO_COUNCIL = [
  { role: "Bull Strategist", code: "BS", note: "Net +0.90 OFI depth absorption; institutional custody inflows remain constructive." },
  { role: "Macro Risk Bear", code: "MB", note: "7 bps round-trip execution cost modeled; avoid uncompensated short-window churn." },
  { role: "Quant Risk Officer", code: "QR", note: "VPIN at 0.25 (clean liquidity). 1.0x spot-only policy lock & kill-switch verified." },
  { role: "Synthesis Chair", code: "EC", note: "Authorized: 1x unlevered spot tranche staged with SHA-256 governance receipt." },
];

const STAGE_EXPLAINERS: Record<string, { title: string; guarantee: string }> = {
  detect: { title: "01 · Detect", guarantee: "Deterministic telemetry isolates SLA breaches, liquidity shifts, and stale syncs with zero noise." },
  investigate: { title: "02 · Investigate", guarantee: "4-specialist AI council debates opposing theses with strict point-in-time evidence cutoffs." },
  compare: { title: "03 · Compare", guarantee: "Cost-aware replays (fees + slippage) and break-even curves test options before commitment." },
  propose: { title: "04 · Propose", guarantee: "Every candidate action binds to a canonical SHA-256 payload digest and idempotency key." },
  authorize: { title: "05 · Authorize", guarantee: "Human role-gated dual control checks active subscriptions, policy version, and TTL expiry." },
  act: { title: "06 · Act", guarantee: "Outbox execution runs strictly inside allowlisted bounds (1x spot only, allowlisted vaults)." },
  "independently verify": { title: "07 · Independently Verify", guarantee: "Separate readback confirms real post-action state instead of trusting acknowledgment." },
  measure: { title: "08 · Measure", guarantee: "Proof-of-Results ledger tracks realized savings, P&L net of drag, and cryptographic receipts." },
  recover: { title: "09 · Recover", guarantee: "Chain reorgs, RPC outages, or revoked consents trigger non-destructive compensating recovery." },
};

export function ShowcaseLanding({
  theme,
  onToggleTheme,
  onLaunchApp,
  onStartTour,
  onOpenAuth,
  onOpenLegal,
  subs,
  onToggleSub,
  quote,
}: Props) {
  const [heroIdx, setHeroIdx] = useState(0);
  const [councilIdx, setCouncilIdx] = useState(3);
  const [tickBump, setTickBump] = useState(0);
  const [selectedStage, setSelectedStage] = useState<string>("independently verify");
  const [statusModalOpen, setStatusModalOpen] = useState(false);

  // Subtle auto-alive hero motion on first load
  useEffect(() => {
    const id = setInterval(() => {
      setCouncilIdx((prev) => (prev + 1) % HERO_COUNCIL.length);
      setTickBump((prev) => (prev === 0 ? 0.15 : prev === 0.15 ? -0.1 : 0));
    }, 3200);
    return () => clearInterval(id);
  }, []);

  const heroAsset = HERO_ASSETS[heroIdx];
  const livePrice = heroAsset.price + tickBump;

  const minP = Math.min(...heroAsset.points);
  const maxP = Math.max(...heroAsset.points);
  const span = Math.max(0.01, maxP - minP);
  const heroPath = heroAsset.points
    .map((v, i) => {
      const x = 10 + (i / (heroAsset.points.length - 1)) * 320;
      const y = 70 - ((v - minP) / span) * 54;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const heroArea = `${heroPath} L330,76 L10,76 Z`;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Precision Single-Row Top Bar */}
      <header className="sticky top-0 z-30 border-b border-hairline border-line/70 bg-canvas/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-8">
            <a href="#top" className="flex items-center gap-2.5">
              <BrennaLogoMark className="h-7 w-7" />
              <span className="font-mono text-type-sm font-bold tracking-[0.2em] text-ink">BRENNAAI</span>
            </a>
            <nav aria-label="Primary sections" className="hidden items-center gap-6 text-type-xs font-medium text-muted lg:flex">
              <a href="#crypto-desk" className="transition hover:text-ink">
                Crypto Intelligence
              </a>
              <a href="#treasury" className="transition hover:text-ink">
                Business Treasury
              </a>
              <a href="#business-os" className="transition hover:text-ink">
                Business OS
              </a>
              <a href="#architecture" className="transition hover:text-ink">
                Architecture
              </a>
              <a href="#comparison" className="transition hover:text-ink">
                Why BrennaAI
              </a>
              <a href="#pricing" className="transition hover:text-ink">
                Licensing
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-line bg-surface px-3 py-1.5 text-type-xs font-medium text-muted transition hover:border-control hover:text-ink"
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden rounded-full px-3 py-1.5 text-type-xs font-medium text-muted transition hover:text-ink md:inline-block"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onStartTour}
              className="hidden items-center gap-1.5 rounded-full border border-hairline border-accent-champagne/50 bg-surface px-3.5 py-1.5 text-type-xs font-semibold text-accent-champagne transition hover:border-accent-champagne sm:inline-flex"
            >
              <PlayIcon />
              Guided Tour
            </button>
            <button
              type="button"
              onClick={() => onLaunchApp("market")}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow-lg transition hover:opacity-90"
            >
              Launch Platform
              <ArrowRightIcon />
            </button>
          </div>
        </div>
      </header>

      {/* Architectural Grid Hero + Auto-Alive Mini-Terminal */}
      <section id="top" className="bg-grid-architectural relative overflow-hidden border-b border-hairline border-line/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-28 mx-auto h-[28rem] max-w-6xl rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgb(var(--color-emerald) / 0.16) 0%, rgb(var(--color-champagne) / 0.08) 48%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-24">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-hairline border-accent-champagne/45 bg-surface/90 px-3.5 py-1 text-type-xs font-medium text-accent-champagne shadow-sm">
              <ShieldCheckIcon className="h-3.5 w-3.5" />
              Zero-Trust Autonomous Operating System
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl lg:text-[3.55rem] lg:leading-[1.06]">
              Institutional authority for{" "}
              <span className="text-accent-emerald">crypto</span>, treasury &amp; operations.
            </h1>
            <p className="max-w-xl text-body text-muted">
              Unify 1x spot-only crypto intelligence, segregated digital treasury vaults, and 7-stage business execution — where 4 AI specialists deliberate in real time and every decision emits a cryptographic SHA-256 receipt.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onLaunchApp("market")}
                className="inline-flex items-center gap-2 rounded-full bg-accent-emerald px-6 py-3 text-type-sm font-semibold text-canvas shadow-lg transition hover:opacity-90"
              >
                Enter Live Workstation
                <ArrowRightIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onStartTour}
                className="inline-flex items-center gap-2 rounded-full border border-hairline border-control bg-surface/90 px-6 py-3 text-type-sm font-semibold text-ink transition hover:border-accent-champagne"
              >
                <PlayIcon className="h-4 w-4 text-accent-champagne" />
                60-Second Executive Tour
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-5 pt-2 text-type-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircleIcon className="h-3.5 w-3.5 text-accent-emerald" />
                1x Unlevered Spot Lock
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircleIcon className="h-3.5 w-3.5 text-accent-emerald" />
                3 Ring-Fenced USDC Vaults
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircleIcon className="h-3.5 w-3.5 text-accent-emerald" />
                Live 4-Specialist Council
              </span>
            </div>
          </div>

          {/* Interactive Auto-Alive Hero Terminal */}
          <div className="lg:col-span-6">
            <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-6 space-y-4 backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3.5">
                <div className="flex items-center gap-2">
                  {HERO_ASSETS.map((a, i) => (
                    <button
                      key={a.symbol}
                      type="button"
                      onClick={() => setHeroIdx(i)}
                      className={`inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-mono text-type-xs transition ${
                        heroIdx === i
                          ? "border-accent-emerald bg-raised text-ink"
                          : "border-line bg-canvas/50 text-muted hover:text-ink"
                      }`}
                    >
                      <CryptoTokenIcon symbol={a.symbol} className="h-4 w-4" />
                      {a.symbol.split("-")[0]}
                    </button>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-verified-border bg-verified-surface px-3 py-1 font-mono text-[11px] text-verified">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-emerald" />
                  Live Simulation · 1x Spot
                </span>
              </div>

              {/* Price + Live Mini Curve */}
              <div className="grid items-center gap-4 rounded-xl border border-hairline border-line bg-raised p-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <div className="text-[11px] text-muted">{heroAsset.name} Spot Index</div>
                  <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-ink">
                    ${livePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span className="text-accent-emerald">{heroAsset.delta}</span>
                    <span className="text-muted">· Spread {heroAsset.spread}</span>
                  </div>
                </div>
                <div className="sm:col-span-7">
                  <svg viewBox="0 0 340 80" className="h-20 w-full" aria-label={`${heroAsset.symbol} live curve`}>
                    <path d={heroArea} fill="rgb(var(--color-emerald))" fillOpacity="0.12" />
                    <path d={heroPath} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.2" />
                  </svg>
                </div>
              </div>

              {/* Auto-Cycling 4-Specialist Council Feed */}
              <div className="rounded-xl border border-hairline border-line bg-raised p-4 space-y-2.5">
                <div className="flex items-center justify-between text-type-xs">
                  <span className="font-semibold text-ink">Live 4-Specialist Council Feed</span>
                  <span className="font-mono text-[11px] text-accent-champagne">
                    Stage {councilIdx + 1}/4 · {HERO_COUNCIL[councilIdx].role}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {HERO_COUNCIL.map((c, idx) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setCouncilIdx(idx)}
                      className={`rounded-lg border border-hairline px-2 py-1 font-mono text-[10px] transition ${
                        idx === councilIdx
                          ? "border-accent-champagne bg-surface text-accent-champagne"
                          : "border-line/60 bg-canvas/40 text-muted"
                      }`}
                    >
                      {c.code} · {c.role.split(" ")[0]}
                    </button>
                  ))}
                </div>
                <p className="text-type-xs leading-relaxed text-muted">{HERO_COUNCIL[councilIdx].note}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-type-xs">
                <span className="font-mono text-muted tabular-nums">
                  Segregated Vaults: <strong className="text-ink">$1,510.00 USDC</strong> · Coverage 18.3x
                </span>
                <button
                  type="button"
                  onClick={() => onLaunchApp("market")}
                  className="inline-flex items-center gap-1 font-semibold text-accent-emerald hover:underline"
                >
                  Open Full Crypto Desk
                  <ArrowRightIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Executive Proof Metrics Strip */}
      <section className="border-b border-hairline border-line/60 bg-surface/60">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-ink">9-Stage Loop</div>
            <div className="mt-1 text-type-sm text-muted">Closed-loop governance from anomaly detection to verified recovery.</div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-accent-emerald">1.0x Spot Cap</div>
            <div className="mt-1 text-type-sm text-muted">Derivatives &amp; leverage rejected deterministically at the policy gate.</div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-accent-champagne">$1,510 USDC</div>
            <div className="mt-1 text-type-sm text-muted">Ring-fenced Operating, Escrow &amp; Reserve simulation vaults.</div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-ink">SHA-256 Proof</div>
            <div className="mt-1 text-type-sm text-muted">Every approved action binds to an exportable cryptographic receipt.</div>
          </div>
        </div>
      </section>

      {/* 3 Visual Product Showcase Pillars */}
      <div className="mx-auto max-w-7xl space-y-24 px-6 py-20">
        {/* Pillar 01: Crypto Spot Intelligence */}
        <section id="crypto-desk" className="scroll-mt-24 grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              <ChartCandleIcon className="h-4 w-4" />
              01 · Crypto Spot Intelligence
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Institutional market structure without retail leverage traps.
            </h2>
            <p className="text-body text-muted">
              Screen 6 spot pairs with bespoke token telemetry, Order Flow Imbalance (OFI), VPIN toxicity gauges, strict Point-in-Time cutoffs, and a dedicated progressive order ticket that itemizes fee and slippage drag upfront.
            </p>
            <button
              type="button"
              onClick={() => onLaunchApp("market")}
              className="inline-flex items-center gap-2 rounded-full border border-hairline border-accent-emerald bg-verified-surface px-5 py-2.5 text-type-xs font-semibold text-verified transition hover:opacity-90"
            >
              Launch Crypto Spot Desk
              <ArrowRightIcon />
            </button>
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-6 space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between text-type-xs">
              <span className="font-semibold text-ink">Multi-Pair Microstructure &amp; Guardrail Preview</span>
              <span className="font-mono text-accent-emerald">VPIN 0.25 · Clean Flow</span>
            </div>
            <div className="space-y-2 font-mono text-type-xs tabular-nums">
              {[
                { sym: "BTC-USD", px: "$96,420.50", chg: "+2.84%", depth: 88 },
                { sym: "ETH-USD", px: "$3,485.20", chg: "+1.62%", depth: 74 },
                { sym: "SOL-USD", px: "$218.40", chg: "+4.15%", depth: 66 },
              ].map((row) => (
                <div key={row.sym} className="flex items-center gap-3 rounded-xl border border-hairline border-line bg-raised p-3">
                  <CryptoTokenIcon symbol={row.sym} className="h-5 w-5 shrink-0" />
                  <span className="w-20 font-semibold text-ink">{row.sym}</span>
                  <span className="w-24 text-ink">{row.px}</span>
                  <div className="hidden h-2 flex-1 overflow-hidden rounded-full bg-canvas sm:block">
                    <div className="h-2 rounded-full bg-accent-emerald" style={{ width: `${row.depth}%` }} />
                  </div>
                  <span className="ml-auto text-accent-emerald">{row.chg}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline border-line bg-canvas/50 px-3.5 py-2 text-[11px] font-mono text-muted">
              <span>Fee Model: 5 bps + 2 bps slippage</span>
              <span className="text-accent-champagne">Policy Gate: &gt;1.0x Leverage Blocked</span>
            </div>
          </div>
        </section>

        {/* Pillar 02: Business Treasury */}
        <section id="treasury" className="scroll-mt-24 grid items-center gap-12 lg:grid-cols-12">
          <div className="card-specular order-2 rounded-2xl border border-hairline border-line bg-surface p-6 space-y-4 lg:order-1 lg:col-span-7">
            <div className="flex items-center justify-between text-type-xs">
              <span className="font-semibold text-ink">3-Vault Ring-Fenced Architecture</span>
              <span className="font-mono text-verified">18.30x Obligation Coverage</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 font-mono text-type-xs tabular-nums">
              <div className="rounded-xl border border-hairline border-accent-emerald/40 bg-raised p-4">
                <div className="font-sans text-muted">Operating Vault</div>
                <div className="mt-1.5 text-lg font-semibold text-ink">$1,000.00</div>
                <div className="mt-1 text-[11px] text-accent-emerald">Allowlist Gated</div>
              </div>
              <div className="rounded-xl border border-hairline border-accent-champagne/40 bg-raised p-4">
                <div className="font-sans text-muted">Reserve Buffer</div>
                <div className="mt-1.5 text-lg font-semibold text-accent-champagne">$500.00</div>
                <div className="mt-1 text-[11px] text-muted">Depeg Shock Shield</div>
              </div>
              <div className="rounded-xl border border-hairline border-line bg-raised p-4">
                <div className="font-sans text-muted">Milestone Escrow</div>
                <div className="mt-1.5 text-lg font-semibold text-ink">$10.00</div>
                <div className="mt-1 text-[11px] text-verified">Liability Segregated</div>
              </div>
            </div>
            <div className="rounded-xl border border-hairline border-line bg-canvas/50 p-3 font-mono text-[11px] text-muted">
              Stress Twin Verified: Stablecoin Depeg ($1.00 → $0.87 Hold → $1.00 Resume) · RPC Outage Failover · Chain Reorg Reversal
            </div>
          </div>

          <div className="order-1 space-y-5 lg:order-2 lg:col-span-5">
            <div className="inline-flex items-center gap-2 font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              <VaultIcon className="h-4 w-4" />
              02 · Business Treasury
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Treasury custody engineered for depegs, outages &amp; reorgs.
            </h2>
            <p className="text-body text-muted">
              Never commingle operating cash with milestone escrow or reserve buffers. Rehearse shocks in the Digital Twin, enforce destination allowlists and emergency circuit breakers, and post non-destructive reorg reversals.
            </p>
            <button
              type="button"
              onClick={() => onLaunchApp("treasury")}
              className="inline-flex items-center gap-2 rounded-full border border-hairline border-control bg-surface px-5 py-2.5 text-type-xs font-semibold text-ink transition hover:border-accent-champagne"
            >
              Inspect Treasury Vaults
              <ArrowRightIcon />
            </button>
          </div>
        </section>

        {/* Pillar 03: 7-Stage Business OS */}
        <section id="business-os" className="scroll-mt-24 grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              <LayersIcon className="h-4 w-4" />
              03 · 7-Stage Business OS
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              Autonomous operations with zero wallet friction.
            </h2>
            <p className="text-body text-muted">
              Detect missed leads and unpaid invoices (OS1), model staffing vs. automation ROI (OS2), publish allowlisted trackers (OS3), map continuity SPOFs (OS4), enforce 3-org consent redaction (OS5), join private buying pools (OS6), and verify cryptographic receipts (OS7).
            </p>
            <button
              type="button"
              onClick={() => onLaunchApp("business_os")}
              className="inline-flex items-center gap-2 rounded-full border border-hairline border-control bg-surface px-5 py-2.5 text-type-xs font-semibold text-ink transition hover:border-accent-emerald"
            >
              Open 7-Stage Business OS
              <ArrowRightIcon />
            </button>
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-6 space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between text-type-xs">
              <span className="font-semibold text-ink">Connected 7-Stage Execution Spine</span>
              <span className="font-mono text-accent-emerald">No Crypto Wallet Required</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ["OS1", "Immune Scan"],
                ["OS2", "Break-Even Lab"],
                ["OS3", "Safe Builder"],
                ["OS4", "SPOF Continuity"],
                ["OS5", "3-Org Redaction"],
                ["OS6", "Private Co-Op"],
                ["OS7", "Proof Receipts"],
                ["AI", "4-Specialist Room"],
              ].map(([code, name]) => (
                <div key={code} className="rounded-xl border border-hairline border-line bg-raised p-3">
                  <div className="font-mono text-type-xs font-bold text-accent-champagne">{code}</div>
                  <div className="mt-0.5 text-type-xs font-medium text-ink">{name}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive 9-Stage Closed-Loop Cryptographic Architecture */}
        <section id="architecture" className="scroll-mt-24 card-specular rounded-2xl border border-hairline border-line bg-surface p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
                Cryptographic Verification Spine
              </span>
              <h2 className="mt-1 text-2xl font-semibold text-ink">9-Stage Closed-Loop Authority</h2>
            </div>
            <span className="font-mono text-type-xs text-muted">Click any stage to inspect its safety guarantee</span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {publicSiteCopy.closedLoop.steps.map((step, i) => {
              const active = selectedStage === step;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() => setSelectedStage(step)}
                  className={`rounded-xl border border-hairline p-2.5 text-left transition ${
                    active
                      ? "border-accent-emerald bg-verified-surface text-verified"
                      : "border-line bg-raised text-muted hover:text-ink"
                  }`}
                >
                  <div className="font-mono text-[10px]">0{i + 1}</div>
                  <div className="mt-0.5 truncate text-type-xs font-semibold capitalize">{step}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-hairline border-line bg-raised p-4">
            <div>
              <div className="font-mono text-type-xs font-semibold text-accent-emerald">
                {STAGE_EXPLAINERS[selectedStage]?.title}
              </div>
              <p className="mt-1 text-type-sm text-ink">{STAGE_EXPLAINERS[selectedStage]?.guarantee}</p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchApp("overview")}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-control bg-surface px-4 py-2 text-type-xs font-semibold text-ink transition hover:border-accent-emerald"
            >
              Inspect Live Spine
              <ArrowRightIcon />
            </button>
          </div>
        </section>

        {/* Why BrennaAI Wins Comparison Matrix */}
        <section id="comparison" className="scroll-mt-24 space-y-6">
          <div className="text-center space-y-2">
            <span className="font-mono text-type-xs font-semibold uppercase tracking-widest text-accent-champagne">
              Category Benchmark
            </span>
            <h2 className="text-3xl font-semibold text-ink">Built above retail terminals &amp; blind AI wrappers</h2>
          </div>

          <div className="card-specular overflow-x-auto rounded-2xl border border-hairline border-line bg-surface">
            <table className="w-full text-left text-type-xs">
              <thead>
                <tr className="border-b border-hairline border-line bg-raised/70 text-muted">
                  <th className="p-4 font-semibold">Institutional Capability</th>
                  <th className="p-4 font-semibold text-accent-emerald">BrennaAI Platform</th>
                  <th className="p-4 font-semibold">Retail Crypto Terminals</th>
                  <th className="p-4 font-semibold">Generic AI Agent Wrappers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                <tr>
                  <td className="p-4 font-medium text-ink">Leverage &amp; Derivatives Safety</td>
                  <td className="p-4 font-mono text-verified">✓ Hard 1.0x Spot Lock + Kill Switch</td>
                  <td className="p-4 text-muted">Push 20x–100x perp liquidation risk</td>
                  <td className="p-4 text-muted">Unbounded prompt execution</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-ink">Multi-Agent Deliberation</td>
                  <td className="p-4 font-mono text-verified">✓ 4-Specialist Cited Council → Proposal</td>
                  <td className="p-4 text-muted">Single opaque indicator signal</td>
                  <td className="p-4 text-muted">Unverified chat text without citations</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-ink">Treasury Custody &amp; Stress Testing</td>
                  <td className="p-4 font-mono text-verified">✓ 3 Segregated Vaults + Depeg/Reorg Twin</td>
                  <td className="p-4 text-muted">Commingled exchange balances</td>
                  <td className="p-4 text-muted">None</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium text-ink">Post-Action Proof &amp; Auditability</td>
                  <td className="p-4 font-mono text-verified">✓ Independent Readback + SHA-256 Receipt</td>
                  <td className="p-4 text-muted">Exchange fill log only</td>
                  <td className="p-4 text-muted">Blind fire-and-forget webhooks</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Modular Enterprise Licensing */}
        <section id="pricing" className="scroll-mt-24 card-specular rounded-2xl border border-hairline border-line bg-surface p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline border-line pb-5">
            <div>
              <h2 className="text-2xl font-semibold text-ink">Modular Enterprise Licensing</h2>
              <p className="mt-1 text-type-sm text-muted">
                Subscribe to any standalone workspace or activate all three for an automatic 10% enterprise bundle discount.
              </p>
            </div>
            {quote && (
              <div className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-4 py-2 font-mono text-type-sm font-semibold tabular-nums text-verified">
                Selected Total: ${quote.total_usd ?? quote.monthly_total_usd ?? "0.00"}/mo
                {quote.discount_percent ? ` · ${quote.discount_percent}% Bundle Savings` : ""}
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
                    <span className="font-mono text-lg font-semibold tabular-nums text-accent-emerald">{card.testPrice}</span>
                  </div>
                  <p className="mt-3 text-type-sm text-muted">{card.description}</p>
                  <p className="mt-3 text-type-xs text-muted">{card.scope}</p>
                </div>
                <div className="mt-6 space-y-2">
                  <button
                    type="button"
                    onClick={() => onToggleSub(key)}
                    className={`w-full rounded-full border border-hairline px-4 py-2 text-type-xs font-semibold transition ${
                      subs[key]
                        ? "border-verified-border bg-verified-surface text-verified"
                        : "border-control bg-surface text-ink"
                    }`}
                  >
                    {subs[key] ? "Included in Plan (Click to Toggle)" : "Add to Plan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchApp(key)}
                    className="w-full rounded-full px-4 py-1.5 text-type-xs font-medium text-muted transition hover:text-ink"
                  >
                    Open {card.name} →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 5-Column Institutional Footer (Zero Dead Links) */}
      <footer className="border-t border-hairline border-line/60 bg-surface/60 px-6 py-12">
        <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 lg:grid-cols-5 text-type-xs">
          <div className="space-y-3 lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <BrennaLogoMark className="h-6 w-6" />
              <span className="font-mono font-bold tracking-[0.2em] text-ink">BRENNAAI</span>
            </div>
            <p className="max-w-sm text-muted">
              Institutional autonomous operating system for spot-only digital asset research, ring-fenced treasury simulation, and cryptographic business operations.
            </p>
            <button
              type="button"
              onClick={() => setStatusModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-hairline border-verified-border bg-verified-surface px-3 py-1 font-mono text-[11px] text-verified"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent-emerald" />
              All Systems Operational · 12ms
            </button>
          </div>

          <div className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-ink">Workspaces</div>
            <ul className="space-y-1.5 text-muted">
              <li><button type="button" onClick={() => onLaunchApp("overview")} className="hover:text-ink">Executive Overview</button></li>
              <li><button type="button" onClick={() => onLaunchApp("market")} className="hover:text-ink">Crypto Intelligence</button></li>
              <li><button type="button" onClick={() => onLaunchApp("research33")} className="text-accent-emerald hover:underline">Auditable Research Desk (33)</button></li>
              <li><button type="button" onClick={() => onLaunchApp("treasury")} className="hover:text-ink">Business Treasury</button></li>
              <li><button type="button" onClick={() => onLaunchApp("business_os")} className="hover:text-ink">7-Stage Business OS</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-ink">Architecture</div>
            <ul className="space-y-1.5 text-muted">
              <li><a href="#architecture" className="hover:text-ink">9-Stage Closed Loop</a></li>
              <li><a href="#comparison" className="hover:text-ink">Category Benchmark</a></li>
              <li><a href="#pricing" className="hover:text-ink">Modular Licensing</a></li>
              <li><button type="button" onClick={onStartTour} className="hover:text-ink">Interactive Tour</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-ink">Governance &amp; Legal</div>
            <ul className="space-y-1.5 text-muted">
              <li><button type="button" onClick={onOpenAuth} className="hover:text-ink">Role, MFA &amp; Session Access</button></li>
              <li><button type="button" onClick={() => onOpenLegal?.("disclosures")} className="hover:text-ink">Non-Advisory Risk Notice</button></li>
              <li><button type="button" onClick={() => onOpenLegal?.("terms")} className="hover:text-ink">Terms, Privacy &amp; Tenant RLS</button></li>
              <li><button type="button" onClick={() => onOpenLegal?.("refunds")} className="hover:text-ink">$0 ACH, BTCPay &amp; Refund Policy</button></li>
            </ul>
          </div>
        </div>
      </footer>

      {statusModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="card-specular w-full max-w-md rounded-2xl border border-hairline border-line bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-3">
              <span className="font-semibold text-ink">System Telemetry &amp; Safety Bounds</span>
              <button type="button" onClick={() => setStatusModalOpen(false)} className="text-type-xs text-muted hover:text-ink">
                Close
              </button>
            </div>
            <ul className="space-y-2 font-mono text-type-xs text-muted">
              <li>• Crypto Desk: Spot-only research &amp; paper simulation (1.0x max)</li>
              <li>• Treasury Engine: Ring-fenced local simulation (6-dec USDC)</li>
              <li>• Business OS: Declarative allowlist + SHA-256 receipts</li>
              <li className="text-verified">• Verification Spine: Active &amp; Deterministic</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
