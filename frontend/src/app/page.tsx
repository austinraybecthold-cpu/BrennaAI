"use client";

import { useEffect, useState } from "react";
import { BusinessOsWorkspace } from "../components/BusinessOsWorkspace";
import { MarketWorkspace } from "../components/MarketWorkspace";
import { TreasuryWorkspace } from "../components/TreasuryWorkspace";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";

type ActiveProduct = "market" | "treasury" | "business_os";

interface SessionInfo {
  email: string;
  role: string;
  tenant_id: string;
}

const PRODUCTS: { key: ActiveProduct; label: string }[] = [
  { key: "market", label: publicSiteCopy.products.marketIntelligence.name },
  { key: "treasury", label: publicSiteCopy.products.businessTreasury.name },
  { key: "business_os", label: publicSiteCopy.products.businessOs.name },
];

export default function HomePage() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [product, setProduct] = useState<ActiveProduct>("market");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [loginEmail, setLoginEmail] = useState("demo@brenna.local");
  const [loginPassword, setLoginPassword] = useState("LocalDemo!123");
  const [loginStatus, setLoginStatus] = useState<string | null>(null);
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

  async function bootstrapDemoSession() {
    setApiStatus("connecting");
    const res = await apiFetch<{ authenticated: boolean; token: string; tenant_id: string }>(
      "/api/v1/platform/demo/bootstrap",
      { method: "POST" },
    );
    if (res.ok && res.data?.token) {
      setToken(res.data.token);
      setApiStatus("connected");
      const me = await apiFetch<{ tenant_id: string; role: string }>(
        "/api/v1/platform/me",
        {},
        res.data.token,
      );
      setSessionInfo({
        email: "demo@brenna.local",
        role: me.data?.role ?? "owner",
        tenant_id: res.data.tenant_id,
      });
      setLoginStatus("Signed in to local sandbox as demo@brenna.local (owner).");
    } else {
      setApiStatus("offline");
    }
  }

  useEffect(() => {
    bootstrapDemoSession();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteQuery("");
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setAuthModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          tenant_id: sessionInfo.tenant_id,
        }),
      },
    );
    if (res.ok && res.data?.authenticated) {
      setSessionInfo({ email: loginEmail, role: res.data.role, tenant_id: res.data.tenant_id });
      setApiStatus("connected");
      setLoginStatus(`Authenticated ${loginEmail} (${res.data.role}).`);
      setAuthModalOpen(false);
    } else {
      setLoginStatus(`Login failed (HTTP ${res.status}): ${res.error ?? "Invalid credentials"}`);
    }
  }

  function signOut() {
    setToken(null);
    setLoginStatus("Signed out. Sign in with credentials or click Demo Owner Sign-In.");
  }

  async function toggleSubscription(key: ActiveProduct) {
    const next = !subs[key];
    setSubs((prev) => ({ ...prev, [key]: next }));
    if (token) {
      await apiFetch(`/api/v1/platform/demo/toggle-subscription?product=${key}&active=${next}`, { method: "POST" }, token);
    }
  }

  const current = PRODUCTS.find((p) => p.key === product) ?? PRODUCTS[0];

  const paletteActions = [
    { label: "Switch to Market Intelligence (Crypto Spot Desk)", run: () => setProduct("market") },
    { label: "Switch to Business Treasury (USDC Simulation)", run: () => setProduct("treasury") },
    { label: "Switch to Business OS (OS1–OS7 Workflows)", run: () => setProduct("business_os") },
    {
      label: `Toggle Theme (Current: ${theme})`,
      run: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
    },
    { label: "Open Account / Sign-In & Role Modal", run: () => setAuthModalOpen(true) },
    { label: "Toggle Market Intelligence Subscription", run: () => toggleSubscription("market") },
    { label: "Toggle Business Treasury Subscription", run: () => toggleSubscription("treasury") },
    { label: "Toggle Business OS Subscription", run: () => toggleSubscription("business_os") },
  ].filter((a) => !paletteQuery.trim() || a.label.toLowerCase().includes(paletteQuery.toLowerCase()));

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
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => setAuthModalOpen(true)}
              className="rounded border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-accent-champagne hover:text-ink"
            >
              {token && sessionInfo ? `${sessionInfo.email} (${sessionInfo.role})` : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPaletteQuery("");
                setPaletteOpen(true);
              }}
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
        {/* Institutional KPI Telemetry Strip */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded border border-hairline border-line bg-surface px-4 py-3">
            <div className="text-type-xs uppercase tracking-wider text-muted">Active Workspaces</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-title font-semibold text-ink">
                {Object.values(subs).filter(Boolean).length} / 3
              </span>
              <span className="font-mono text-type-xs text-accent-emerald">Entitled</span>
            </div>
          </div>
          <div className="rounded border border-hairline border-line bg-surface px-4 py-3">
            <div className="text-type-xs uppercase tracking-wider text-muted">Crypto Spot Coverage</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-title font-semibold text-ink">6 Pairs</span>
              <span className="font-mono text-type-xs text-accent-champagne">Spot Only · 1x</span>
            </div>
          </div>
          <div className="rounded border border-hairline border-line bg-surface px-4 py-3">
            <div className="text-type-xs uppercase tracking-wider text-muted">Treasury Segregated</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-title font-semibold text-ink">1,510 USDC</span>
              <span className="font-mono text-type-xs text-verified">3 Vaults</span>
            </div>
          </div>
          <div className="rounded border border-hairline border-line bg-surface px-4 py-3">
            <div className="text-type-xs uppercase tracking-wider text-muted">Governance &amp; Audit</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-title font-semibold text-ink">Closed-Loop</span>
              <span className="font-mono text-type-xs text-accent-emerald">Receipted</span>
            </div>
          </div>
        </section>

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
              Screen BTC/ETH/SOL spot trends, run replay &amp; stream 4-role War Room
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

      {/* Searchable Command Palette */}
      {paletteOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24">
          <div className="w-full max-w-lg rounded border border-hairline border-line bg-surface p-4 shadow-xl space-y-3">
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
              placeholder="Search workspaces, theme, account, subscriptions..."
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
          <div className="w-full max-w-md rounded border border-hairline border-line bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-2">
              <span className="text-type-sm font-semibold">Account &amp; Session</span>
              <button type="button" onClick={() => setAuthModalOpen(false)} className="text-type-xs text-muted">
                Close
              </button>
            </div>
            {sessionInfo && (
              <div className="rounded border border-hairline border-line bg-raised p-3 font-mono text-type-xs space-y-1">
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
