"use client";

import { useCallback, useEffect, useState } from "react";
import { BusinessOsWorkspace } from "../components/BusinessOsWorkspace";
import { MarketWorkspace } from "../components/MarketWorkspace";
import { ShowcaseLanding } from "../components/ShowcaseLanding";
import { TreasuryWorkspace } from "../components/TreasuryWorkspace";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";

type ActiveView = "overview" | "market" | "treasury" | "business_os";
type ProductKey = "market" | "treasury" | "business_os";

interface SessionInfo {
  email: string;
  role: string;
  tenant_id: string;
}

interface QuoteData {
  products: string[];
  subtotal_usd?: string;
  discount_percent?: number;
  total_usd?: string;
  monthly_total_usd?: string;
}

interface ReceiptSummary {
  id: string;
  product: string;
  action_id: string;
  bundle_hash: string;
}

interface MemoryRead {
  memory_key: string;
  version: number;
  provenance: string;
  content: string;
}

const NAV_ITEMS: { key: ActiveView; label: string; tag: string }[] = [
  { key: "overview", label: "Executive Overview", tag: "Briefing" },
  { key: "market", label: publicSiteCopy.products.marketIntelligence.name, tag: "Crypto Spot" },
  { key: "treasury", label: publicSiteCopy.products.businessTreasury.name, tag: "USDC Vaults" },
  { key: "business_os", label: publicSiteCopy.products.businessOs.name, tag: "OS1–OS7" },
];

export default function HomePage() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [showLanding, setShowLanding] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>("overview");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [loginEmail, setLoginEmail] = useState("demo@brenna.local");
  const [loginPassword, setLoginPassword] = useState("LocalDemo!123");
  const [loginStatus, setLoginStatus] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<"connecting" | "connected" | "offline">("connecting");
  const [activeLoopStep, setActiveLoopStep] = useState<string>("detect");
  const [subs, setSubs] = useState<Record<ProductKey, boolean>>({
    market: true,
    treasury: true,
    business_os: true,
  });
  const [quote, setQuote] = useState<QuoteData | null>(null);

  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [rehearsalSha, setRehearsalSha] = useState<string | null>(null);
  const [memKey, setMemKey] = useState("exec_thesis_btc");
  const [memContent, setMemContent] = useState("Spot-only institutional allocation; 1x max leverage enforced.");
  const [memResult, setMemResult] = useState<MemoryRead | null>(null);
  const [memLog, setMemLog] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const fetchQuote = useCallback(async (currentSubs: Record<ProductKey, boolean>) => {
    const selected = (Object.keys(currentSubs) as ProductKey[]).filter((k) => currentSubs[k]);
    if (selected.length === 0) {
      setQuote({ products: [], subtotal_usd: "0.00", discount_percent: 0, total_usd: "0.00" });
      return;
    }
    const res = await apiFetch<QuoteData>(`/api/v1/platform/billing/quote?products=${selected.join(",")}`);
    if (res.ok && res.data) {
      setQuote(res.data);
    }
  }, []);

  const bootstrapDemoSession = useCallback(async () => {
    setApiStatus("connecting");
    const res = await apiFetch<{ authenticated: boolean; token: string; tenant_id: string }>(
      "/api/v1/platform/demo/bootstrap",
      { method: "POST" },
    );
    if (res.ok && res.data?.token) {
      setToken(res.data.token);
      setApiStatus("connected");
      const me = await apiFetch<{ tenant_id: string; role: string }>("/api/v1/platform/me", {}, res.data.token);
      setSessionInfo({
        email: "demo@brenna.local",
        role: me.data?.role ?? "owner",
        tenant_id: res.data.tenant_id,
      });
      setLoginStatus("Authenticated to local sandbox as demo@brenna.local (owner).");
    } else {
      setApiStatus("offline");
    }
  }, []);

  useEffect(() => {
    bootstrapDemoSession();
    fetchQuote({ market: true, treasury: true, business_os: true });
  }, [bootstrapDemoSession, fetchQuote]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteQuery("");
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setAuthModalOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function openEvidenceDrawer() {
    setDrawerOpen(true);
    if (!token) return;
    const [recRes, repRes] = await Promise.all([
      apiFetch<ReceiptSummary[]>("/api/v1/platform/receipts", {}, token),
      apiFetch<{ bundle_sha256: string }>("/api/v1/treasury/policy/rehearsal-report", {}, token),
    ]);
    if (recRes.ok && recRes.data) setReceipts(recRes.data);
    if (repRes.ok && repRes.data) setRehearsalSha(repRes.data.bundle_sha256);
  }

  async function saveMemoryVersion() {
    if (!token) return;
    const w = await apiFetch<{ memory_key: string; version: number }>(
      "/api/v1/platform/memory",
      {
        method: "POST",
        body: JSON.stringify({
          product: "market",
          memory_key: memKey,
          acl_roles: ["owner", "admin"],
          provenance: "executive_cockpit_drawer",
          content: memContent,
        }),
      },
      token,
    );
    if (w.ok && w.data) {
      setMemLog(`Saved ${w.data.memory_key} v${w.data.version} (ACL: owner, admin).`);
      const r = await apiFetch<MemoryRead>(`/api/v1/platform/memory/market/${encodeURIComponent(memKey)}`, {}, token);
      if (r.ok && r.data) setMemResult(r.data);
    } else {
      setMemLog(`Memory error: ${w.error}`);
    }
  }

  function exportAuditPack() {
    const payload = { exported_at: new Date().toISOString(), rehearsal_sha256: rehearsalSha, receipts, latest_memory: memResult };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "brenna-audit-pack.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionInfo?.tenant_id) {
      await bootstrapDemoSession();
      return;
    }
    const res = await apiFetch<{ authenticated: boolean; tenant_id: string; role: string }>(
      "/api/v1/platform/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email: loginEmail, password: loginPassword, tenant_id: sessionInfo.tenant_id }),
      },
    );
    if (res.ok && res.data?.authenticated) {
      setSessionInfo({ email: loginEmail, role: res.data.role, tenant_id: res.data.tenant_id });
      setApiStatus("connected");
      setLoginStatus(`Authenticated ${loginEmail} (${res.data.role}).`);
      setAuthModalOpen(false);
    } else {
      setLoginStatus(`Sign-in denied (HTTP ${res.status}): ${res.error ?? "Invalid credentials"}`);
    }
  }

  function signOut() {
    setToken(null);
    setLoginStatus("Signed out. Enter credentials or use Demo Owner Sign-In.");
  }

  async function toggleSubscription(key: ProductKey) {
    const nextMap = { ...subs, [key]: !subs[key] };
    setSubs(nextMap);
    fetchQuote(nextMap);
    if (token) {
      await apiFetch(`/api/v1/platform/demo/toggle-subscription?product=${key}&active=${nextMap[key]}`, { method: "POST" }, token);
    }
  }

  const paletteActions = [
    { label: "View Public Flagship Showcase", run: () => setShowLanding(true) },
    { label: "Go to Executive Overview", run: () => { setShowLanding(false); setActiveView("overview"); } },
    { label: "Go to Market Intelligence (Crypto Spot)", run: () => { setShowLanding(false); setActiveView("market"); } },
    { label: "Go to Business Treasury (Segregated Vaults)", run: () => { setShowLanding(false); setActiveView("treasury"); } },
    { label: "Go to Business OS (OS1–OS7)", run: () => { setShowLanding(false); setActiveView("business_os"); } },
    { label: "Open Evidence & Memory Vault Drawer", run: () => { setShowLanding(false); openEvidenceDrawer(); } },
    { label: `Switch Theme (Current: ${theme})`, run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
    { label: "Open Account & Session Modal", run: () => setAuthModalOpen(true) },
  ].filter((a) => !paletteQuery.trim() || a.label.toLowerCase().includes(paletteQuery.toLowerCase()));

  const activeNav = NAV_ITEMS.find((n) => n.key === activeView) ?? NAV_ITEMS[0];
  const activeCount = Object.values(subs).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {showLanding ? (
        <ShowcaseLanding
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          onLaunchApp={(view) => {
            setActiveView(view);
            setShowLanding(false);
          }}
          onOpenAuth={() => setAuthModalOpen(true)}
          subs={subs}
          onToggleSub={toggleSubscription}
          quote={quote}
        />
      ) : (
        <>
          {/* Sticky Top Command Bar */}
          <header className="sticky top-0 z-30 border-b border-hairline border-line bg-surface/95 px-4 py-2.5 backdrop-blur">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowLanding(true)}
                  className="rounded-full border border-hairline border-control bg-raised px-2.5 py-0.5 text-[11px] font-medium text-muted transition hover:text-ink"
                >
                  ← Showcase
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("overview")}
                  className="flex items-center gap-2 font-mono text-type-sm font-semibold tracking-widest text-accent-champagne"
                >
                  <span className="h-2 w-2 rounded-full bg-accent-emerald" />
                  BRENNAAI
                </button>
            <div className="hidden items-center gap-3 border-l border-hairline border-line pl-4 font-mono text-type-xs text-muted xl:flex tabular-nums">
              <span>
                BTC-USD <strong className="text-ink">$96,420</strong> <span className="text-accent-emerald">+2.84%</span>
              </span>
              <span>·</span>
              <span>
                ETH-USD <strong className="text-ink">$3,485</strong> <span className="text-accent-emerald">+1.62%</span>
              </span>
              <span>·</span>
              <span>
                SOL-USD <strong className="text-ink">$218.40</strong> <span className="text-accent-emerald">+4.15%</span>
              </span>
              <span>·</span>
              <span className="text-accent-champagne">1,510 USDC Segregated</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded border border-hairline px-2 py-0.5 font-mono text-type-xs ${
                apiStatus === "connected"
                  ? "border-verified-border bg-verified-surface text-verified"
                  : "border-pending-border bg-pending-surface text-pending"
              }`}
            >
              System: {apiStatus === "connected" ? "Verified" : apiStatus}
            </span>
            <button
              type="button"
              onClick={openEvidenceDrawer}
              className="rounded border border-hairline border-accent-champagne/60 bg-raised px-2.5 py-1 font-mono text-type-xs text-accent-champagne transition hover:border-accent-champagne"
            >
              Evidence &amp; Memory
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink transition hover:border-accent-emerald"
            >
              {token && sessionInfo ? `${sessionInfo.email} (${sessionInfo.role})` : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPaletteQuery("");
                setPaletteOpen(true);
              }}
              className="rounded border border-hairline border-control bg-surface px-2.5 py-1 text-type-xs text-muted transition hover:text-ink"
            >
              Search (Ctrl+K)
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="rounded border border-hairline border-control bg-surface px-2.5 py-1 text-type-xs text-ink transition hover:border-accent-champagne"
            >
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
          </div>
        </div>
      </header>

      {/* Institutional Cockpit Grid: Left Workspace Rail + Main Stage */}
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[230px_1fr]">
        <aside className="space-y-4">
          <nav aria-label="Workspace navigation" className="flex flex-wrap gap-1.5 lg:flex-col">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveView(item.key)}
                  className={`flex items-center justify-between gap-2 rounded border border-hairline px-3 py-2 text-left text-type-xs transition-all duration-200 ${
                    active
                      ? "border-accent-emerald bg-raised text-ink shadow-sm"
                      : "border-line bg-surface text-muted hover:border-control hover:text-ink"
                  }`}
                >
                  <span className="font-medium">{item.label}</span>
                  <span className="font-mono text-[10px] text-accent-champagne">{item.tag}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden rounded-xl border border-hairline border-line bg-surface p-4 shadow text-type-xs space-y-2 lg:block">
            <div className="font-semibold uppercase tracking-wider text-muted">Closed-Loop Authority</div>
            <div className="space-y-1 font-mono text-[11px]">
              {publicSiteCopy.closedLoop.steps.map((step) => (
                <div
                  key={step}
                  className={`rounded px-2 py-0.5 ${
                    activeLoopStep === step
                      ? "bg-verified-surface text-verified font-semibold"
                      : "text-muted"
                  }`}
                >
                  {activeLoopStep === step ? "▶ " : "• "}
                  {step}
                </div>
              ))}
            </div>
          </div>
        </aside>

        <main className="min-w-0 space-y-6">
          {/* Closed-Loop Authority Compact Ribbon (Mobile/Tablet & Active State) */}
          <section className="rounded border border-hairline border-line bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-type-xs font-semibold uppercase tracking-wider text-muted">
                Active Workspace: <span className="text-ink">{activeNav.label}</span>
              </span>
              <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                <span className="text-muted">Current Stage:</span>
                <span className="rounded border border-hairline border-verified-border bg-verified-surface px-2 py-0.5 text-verified">
                  {activeLoopStep}
                </span>
              </div>
            </div>
          </section>

          {activeView === "overview" && (
            <div className="space-y-6">
              {/* Flagship Institutional Hero */}
              <section
                className="rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl space-y-4"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at top right, rgb(var(--color-emerald) / 0.10), transparent 55%)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded border border-hairline border-accent-champagne/60 bg-raised px-2.5 py-0.5 font-mono text-type-xs text-accent-champagne">
                    ZERO-TRUST AUTONOMOUS AUTHORITY
                  </span>
                  <span className="font-mono text-type-xs text-muted">3 Independent Products · 1 Cryptographic Audit Spine</span>
                </div>
                <h1 className="text-title font-semibold tracking-tight text-ink sm:text-display">
                  Make high-stakes decisions with an unbreakable record.
                </h1>
                <p className="max-w-3xl text-type-sm text-muted">
                  Institutional crypto spot intelligence, segregated digital treasury controls, and autonomous service-business operations — every recommendation bound by policy digests, independent verification, and cryptographic receipts.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveView("market")}
                    className="rounded border border-hairline border-accent-emerald bg-verified-surface px-4 py-2 text-type-xs font-semibold text-verified transition hover:opacity-90"
                  >
                    Launch Crypto Spot Desk
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("treasury")}
                    className="rounded border border-hairline border-control bg-raised px-4 py-2 text-type-xs font-semibold text-ink transition hover:border-accent-champagne"
                  >
                    Inspect Treasury Vaults
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("business_os")}
                    className="rounded border border-hairline border-control bg-raised px-4 py-2 text-type-xs font-semibold text-ink transition hover:border-accent-emerald"
                  >
                    Open 7-Stage Business OS
                  </button>
                </div>
              </section>

              {/* Institutional Telemetry Grid */}
              <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-hairline border-line bg-surface p-5 shadow-lg">
                  <div className="text-type-xs uppercase tracking-wider text-muted">Entitled Suite</div>
                  <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-title font-semibold text-ink">{activeCount} / 3</span>
                    <span className="text-type-xs text-accent-emerald">Modular</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-hairline border-line bg-surface p-5 shadow-lg">
                  <div className="text-type-xs uppercase tracking-wider text-muted">Crypto Coverage</div>
                  <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-title font-semibold text-ink">6 Spot Pairs</span>
                    <span className="text-type-xs text-accent-champagne">1x Spot Only</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-hairline border-line bg-surface p-5 shadow-lg">
                  <div className="text-type-xs uppercase tracking-wider text-muted">Treasury Capital</div>
                  <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-title font-semibold text-ink">1,510 USDC</span>
                    <span className="text-type-xs text-verified">3 Segregated</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-hairline border-line bg-surface p-5 shadow-lg">
                  <div className="text-type-xs uppercase tracking-wider text-muted">Verification Spine</div>
                  <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-title font-semibold text-ink">9-Stage Loop</span>
                    <span className="text-type-xs text-accent-emerald">Receipted</span>
                  </div>
                </div>
              </section>

              {/* Live 3-Product Bundle Configurator */}
              <section className="rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
                  <div>
                    <h2 className="font-semibold text-ink">Modular Enterprise Licensing &amp; Live Bundle Quote</h2>
                    <p className="text-type-xs text-muted">
                      Toggle any product independently. Selecting all three applies an automatic 10% bundle discount.
                    </p>
                  </div>
                  {quote && (
                    <div className="rounded border border-hairline border-accent-emerald bg-verified-surface px-3 py-1.5 font-mono text-type-xs text-verified tabular-nums">
                      Live Quote: ${quote.total_usd ?? quote.monthly_total_usd ?? "0.00"}/mo
                      {quote.discount_percent ? ` (${quote.discount_percent}% Bundle Discount Applied)` : ""}
                    </div>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  {(
                    [
                      ["market", publicSiteCopy.products.marketIntelligence],
                      ["treasury", publicSiteCopy.products.businessTreasury],
                      ["business_os", publicSiteCopy.products.businessOs],
                    ] as const
                  ).map(([key, card]) => (
                    <div key={key} className="flex flex-col justify-between rounded-2xl border border-hairline border-line bg-raised p-5 shadow-lg">
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-semibold text-ink">{card.name}</h3>
                          <span className="font-mono text-type-sm text-accent-emerald">{card.testPrice}</span>
                        </div>
                        <p className="mt-2 text-type-xs text-muted">{card.description}</p>
                        <p className="mt-2 text-[11px] text-muted">{card.scope}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSubscription(key)}
                        className={`mt-4 w-full rounded border border-hairline px-3 py-1.5 text-type-xs font-medium transition ${
                          subs[key]
                            ? "border-verified-border bg-verified-surface text-verified"
                            : "border-control bg-surface text-ink"
                        }`}
                      >
                        {subs[key] ? "Active in Sandbox (Click to Cancel)" : "Canceled (Click to Subscribe)"}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeView !== "overview" && (
            <section className="rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-title font-semibold">{activeNav.label}</h1>
                <span
                  className={`rounded border border-hairline px-2 py-0.5 text-type-xs ${
                    subs[activeView]
                      ? "border-verified-border bg-verified-surface text-verified"
                      : "border-denied-border bg-denied-surface text-denied"
                  }`}
                >
                  {subs[activeView] ? "Entitled · Local Sandbox" : "Access Disabled (Subscription Canceled)"}
                </span>
              </div>
              {activeView === "market" && <MarketWorkspace token={token} onLoopStep={setActiveLoopStep} />}
              {activeView === "treasury" && <TreasuryWorkspace token={token} onLoopStep={setActiveLoopStep} />}
              {activeView === "business_os" && <BusinessOsWorkspace token={token} onLoopStep={setActiveLoopStep} />}
            </section>
          )}
        </main>
      </div>
        </>
      )}

      {/* Global Slide-Over Evidence & Memory Vault Drawer */}
      {drawerOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="h-full w-full max-w-md overflow-y-auto border-l border-hairline border-line bg-surface p-5 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-3">
              <div>
                <h2 className="font-semibold text-ink">Evidence &amp; Institutional Memory Vault</h2>
                <p className="text-type-xs text-muted">Cryptographic receipts &amp; versioned role-ACL memory</p>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} className="text-type-xs text-muted hover:text-ink">
                Close
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-hairline border-line bg-raised p-4 shadow text-type-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-accent-champagne">Audit Pack &amp; Rehearsal Proof</span>
                <button
                  type="button"
                  onClick={exportAuditPack}
                  className="rounded border border-hairline border-accent-emerald px-2 py-0.5 text-accent-emerald"
                >
                  Export Audit Pack JSON
                </button>
              </div>
              {rehearsalSha && (
                <div className="break-all font-mono text-[11px] text-muted">
                  Treasury Rehearsal SHA-256: <span className="text-ink">{rehearsalSha}</span>
                </div>
              )}
              <div className="font-mono text-[11px] text-muted">Platform Receipts Recorded: {receipts.length}</div>
              {receipts.slice(0, 4).map((r) => (
                <div key={r.id} className="rounded border border-hairline border-line bg-surface p-2 font-mono text-[11px]">
                  <div>{r.product} · {r.action_id.slice(0, 8)}…</div>
                  <div className="truncate text-accent-emerald">{r.bundle_hash}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 rounded-xl border border-hairline border-line bg-raised p-4 shadow text-type-xs">
              <div className="font-semibold text-ink">Versioned Institutional Memory (ACL: owner, admin)</div>
              <input
                type="text"
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                aria-label="Memory key"
                className="w-full rounded border border-hairline border-control bg-surface px-2.5 py-1.5 font-mono text-type-xs text-ink"
              />
              <textarea
                rows={3}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                aria-label="Memory content"
                className="w-full rounded border border-hairline border-control bg-surface p-2 text-type-xs text-ink"
              />
              <button
                type="button"
                onClick={saveMemoryVersion}
                className="rounded border border-hairline border-verified-border bg-verified-surface px-3 py-1.5 font-medium text-verified"
              >
                Save New Version to Memory Vault
              </button>
              {memLog && <div className="font-mono text-[11px] text-accent-champagne">{memLog}</div>}
              {memResult && (
                <div className="rounded border border-hairline border-line bg-surface p-2 font-mono text-[11px]">
                  v{memResult.version} · {memResult.provenance}: {memResult.content}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Searchable Command Palette */}
      {paletteOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24">
          <div className="w-full max-w-lg rounded-2xl border border-hairline border-line bg-surface p-5 shadow-lg shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-2">
              <span className="text-type-sm font-medium">Executive Command Palette</span>
              <button type="button" onClick={() => setPaletteOpen(false)} className="text-type-xs text-muted">
                Esc
              </button>
            </div>
            <input
              type="search"
              autoFocus
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              placeholder="Search workspaces, audit drawer, theme, account..."
              aria-label="Command palette search"
              className="w-full rounded border border-hairline border-control bg-raised px-3 py-1.5 text-type-xs text-ink"
            />
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {paletteActions.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => {
                    act.run();
                    setPaletteOpen(false);
                  }}
                  className="block w-full rounded px-3 py-2 text-left text-type-xs hover:bg-raised"
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Account & Sign-In Modal */}
      {authModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24">
          <div className="w-full max-w-md rounded-2xl border border-hairline border-line bg-surface p-6 shadow-xl shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-2">
              <span className="text-type-sm font-semibold">Account &amp; Session</span>
              <button type="button" onClick={() => setAuthModalOpen(false)} className="text-type-xs text-muted">
                Close
              </button>
            </div>
            {sessionInfo && (
              <div className="rounded-xl border border-hairline border-line bg-raised p-4 shadow font-mono text-type-xs space-y-1">
                <div>User: {sessionInfo.email}</div>
                <div>Role: {sessionInfo.role}</div>
                <div className="truncate">Tenant: {sessionInfo.tenant_id}</div>
              </div>
            )}
            <form onSubmit={handlePasswordLogin} className="space-y-2.5">
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="Email"
                aria-label="Login email"
                className="w-full rounded border border-hairline border-control bg-raised px-3 py-1.5 text-type-xs text-ink"
              />
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Password"
                aria-label="Login password"
                className="w-full rounded border border-hairline border-control bg-raised px-3 py-1.5 text-type-xs text-ink"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="rounded border border-hairline border-accent-emerald bg-verified-surface px-3 py-1.5 text-type-xs font-medium text-verified"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={bootstrapDemoSession}
                  className="rounded border border-hairline border-control bg-raised px-3 py-1.5 text-type-xs text-ink"
                >
                  Demo Owner Sign-In
                </button>
                {token && (
                  <button
                    type="button"
                    onClick={signOut}
                    className="rounded border border-hairline border-denied-border bg-denied-surface px-3 py-1.5 text-type-xs text-denied"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </form>
            {loginStatus && <p className="font-mono text-type-xs text-muted">{loginStatus}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
