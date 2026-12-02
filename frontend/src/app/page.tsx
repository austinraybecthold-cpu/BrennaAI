"use client";

import { useCallback, useEffect, useState } from "react";
import { BusinessOsWorkspace } from "../components/BusinessOsWorkspace";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BrennaLogoMark,
  ChartCandleIcon,
  CopyButton,
  LayersIcon,
  MoonIcon,
  PlayIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  VaultIcon,
} from "../components/Icons";
import { LegalDisclosuresModal, type LegalTab } from "../components/LegalDisclosuresModal";
import { MarketWorkspace } from "../components/MarketWorkspace";
import { Research33Lab } from "../components/Research33Lab";
import { ShowcaseLanding } from "../components/ShowcaseLanding";
import { TreasuryWorkspace } from "../components/TreasuryWorkspace";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";

type ActiveView = "overview" | "market" | "research33" | "treasury" | "business_os";
type ProductKey = "market" | "treasury" | "business_os";

interface SessionInfo {
  displayName: string;
  title: string;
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

const TOUR_STEPS: { view: ActiveView; openDrawer?: boolean; title: string; caption: string }[] = [
  {
    view: "market",
    title: "Step 1/4 · Institutional Crypto Spot Desk",
    caption: "Screen 6 spot pairs, inspect VPIN flow toxicity, convene the 4-specialist council, and stage 1x unlevered spot orders with upfront fee & slippage math.",
  },
  {
    view: "treasury",
    title: "Step 2/4 · Segregated Digital Treasury",
    caption: "Operating ($1,000), Reserve ($500), and Milestone Escrow ($10) vaults remain strictly separated and stress-tested against depegs, outages, and reorgs.",
  },
  {
    view: "business_os",
    title: "Step 3/4 · 7-Stage Autonomous Business OS",
    caption: "Scan operations ledgers, model staffing vs. automation ROI, enforce 3-org field redaction, and convert council decisions into cryptographic receipts.",
  },
  {
    view: "overview",
    openDrawer: true,
    title: "Step 4/4 · Cryptographic Audit & Memory Vault",
    caption: "Every action across the platform emits a SHA-256 verification certificate and stores role-ACL institutional memory ready for board export.",
  },
];

export default function HomePage() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [showLanding, setShowLanding] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>("overview");
  const [tourStep, setTourStep] = useState<number | null>(null);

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

  // Boom 1: Legal modal, Zero-Fee Billing Checkout, TOTP MFA & Session lifecycle, Public Receipt Verifier & SSRF Alert Guard
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>("disclosures");

  const [billingRail, setBillingRail] = useState<"ach_direct" | "btcpay_self_hosted" | "stripe_card">("ach_direct");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [activeInvoice, setActiveInvoice] = useState<{
    invoice_id: string;
    invoice_number: string;
    rail: string;
    billing_cycle: string;
    amount_usd: string;
    processor_fee_estimate_usd: string;
    status: string;
    remittance_memo: string;
    instructions: Record<string, unknown>;
    sha256_seal: string;
  } | null>(null);
  const [billingStatusMsg, setBillingStatusMsg] = useState<string | null>(null);

  const [mfaBundle, setMfaBundle] = useState<{
    totp_secret: string;
    recovery_codes: string[];
    current_demo_code: string;
  } | null>(null);
  const [mfaInput, setMfaInput] = useState("");
  const [mfaLog, setMfaLog] = useState<string | null>(null);

  const [verifyHashInput, setVerifyHashInput] = useState("");
  const [verifyHashLog, setVerifyHashLog] = useState<string | null>(null);
  const [webhookUrlInput, setWebhookUrlInput] = useState("https://discord.com/api/webhooks/demo-channel");
  const [webhookLog, setWebhookLog] = useState<string | null>(null);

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
        displayName: "Alex Mercer",
        title: "Managing Partner",
        email: "demo@brenna.local",
        role: me.data?.role ?? "owner",
        tenant_id: res.data.tenant_id,
      });
      setLoginStatus("Session verified: Alex Mercer · Managing Partner.");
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

  const openEvidenceDrawer = useCallback(async () => {
    setDrawerOpen(true);
    if (!token) return;
    const [recRes, repRes] = await Promise.all([
      apiFetch<ReceiptSummary[]>("/api/v1/platform/receipts", {}, token),
      apiFetch<{ bundle_sha256: string }>("/api/v1/treasury/policy/rehearsal-report", {}, token),
    ]);
    if (recRes.ok && recRes.data) setReceipts(recRes.data);
    if (repRes.ok && repRes.data) setRehearsalSha(repRes.data.bundle_sha256);
  }, [token]);

  function goToTourStep(idx: number | null) {
    if (idx === null || idx < 0 || idx >= TOUR_STEPS.length) {
      setTourStep(null);
      setDrawerOpen(false);
      return;
    }
    const step = TOUR_STEPS[idx];
    setShowLanding(false);
    setActiveView(step.view);
    setTourStep(idx);
    if (step.openDrawer) {
      openEvidenceDrawer();
    } else {
      setDrawerOpen(false);
    }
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
      setMemLog(`Committed ${w.data.memory_key} v${w.data.version} (ACL: Partner / Admin).`);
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

  function downloadSealedSvgCard() {
    const targetHash = rehearsalSha ?? receipts[0]?.bundle_hash ?? "0".repeat(64);
    const recId = receipts[0]?.id ?? "rcpt-genesis-verified";
    const prod = receipts[0]?.product ?? "unified_spine";
    const ts = new Date().toISOString();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="320" viewBox="0 0 760 320">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070b14"/>
      <stop offset="65%" stop-color="#0f1f38"/>
      <stop offset="100%" stop-color="#092922"/>
    </linearGradient>
  </defs>
  <rect width="760" height="320" rx="20" fill="url(#bg)" stroke="#10b981" stroke-width="2"/>
  <text x="36" y="48" fill="#34d399" font-family="monospace" font-size="12" letter-spacing="2">BRENNAAI · CRYPTOGRAPHIC VERIFICATION CERTIFICATE</text>
  <text x="36" y="84" fill="#ffffff" font-family="sans-serif" font-size="24" font-weight="bold">Sealed Execution &amp; Governance Receipt</text>
  <text x="36" y="116" fill="#cbd5e1" font-family="monospace" font-size="13">Receipt ID: ${recId}   |   Scope: ${prod}   |   1.0x Non-Custodial Policy</text>
  <rect x="36" y="138" width="688" height="84" rx="12" fill="#0b1324" stroke="#1e293b"/>
  <text x="52" y="164" fill="#fde68a" font-family="monospace" font-size="11">SHA-256 BUNDLE DIGEST</text>
  <text x="52" y="192" fill="#10b981" font-family="monospace" font-size="14" font-weight="bold">${targetHash}</text>
  <text x="36" y="258" fill="#94a3b8" font-family="sans-serif" font-size="11">Sealed At: ${ts} · Deterministic Python Decimal &amp; Append-Only Chain</text>
  <text x="36" y="282" fill="#64748b" font-family="sans-serif" font-size="10">Notice: Verifies state integrity &amp; provenance only; not investment advice or live PnL guarantee.</text>
</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `brenna-proof-${recId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPrintableInvoice() {
    if (!activeInvoice) return;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ${activeInvoice.invoice_number}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;max-width:760px;margin:40px auto;color:#0f172a;line-height:1.5;padding:0 20px}
.hdr{background:#070b14;color:#fff;padding:24px 28px;border-radius:12px;border-bottom:4px solid #10b981}
table{width:100%;border-collapse:collapse;margin:20px 0}th,td{border:1px solid #cbd5e1;padding:10px 12px;text-align:left}
th{background:#f1f5f9}.mono{font-family:Consolas,monospace;font-size:12px;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #cbd5e1}</style></head>
<body><div class="hdr"><div style="color:#34d399;font-family:Consolas,monospace;font-size:12px">BRENNAAI · COMPLIANT B2B SOFTWARE INVOICE</div>
<h1 style="margin:6px 0 0 0">Invoice ${activeInvoice.invoice_number}</h1></div>
<table><tr><th>Billing Rail</th><td>${activeInvoice.rail}</td><th>Status</th><td>${activeInvoice.status}</td></tr>
<tr><th>Billing Cycle</th><td>${activeInvoice.billing_cycle}</td><th>Processor Fee</th><td>$${activeInvoice.processor_fee_estimate_usd}</td></tr>
<tr><th>Total Amount Due (USD)</th><td colspan="3"><strong>$${activeInvoice.amount_usd} USD</strong></td></tr></table>
<div class="mono"><strong>Required Remittance Memo:</strong> ${activeInvoice.remittance_memo}<br/>
<strong>SHA-256 Invoice Seal:</strong> ${activeInvoice.sha256_seal}</div>
<p style="font-size:12px;color:#64748b;margin-top:24px">BrennaAI Enterprise SaaS · Non-custodial analytics, treasury simulation &amp; workflow software (not investment, legal, or tax advice). Use Ctrl+P / Save as PDF to archive.</p>
</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeInvoice.invoice_number}.html`;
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
      setSessionInfo({
        displayName: loginEmail.startsWith("demo") ? "Alex Mercer" : loginEmail.split("@")[0],
        title: "Managing Partner",
        email: loginEmail,
        role: res.data.role,
        tenant_id: res.data.tenant_id,
      });
      setApiStatus("connected");
      setLoginStatus(`Authenticated ${loginEmail} (${res.data.role}).`);
      setAuthModalOpen(false);
    } else {
      setLoginStatus(`Sign-in denied (HTTP ${res.status}): ${res.error ?? "Invalid credentials"}`);
    }
  }

  function signOut() {
    setToken(null);
    setLoginStatus("Signed out. Enter credentials or click Partner Preset Sign-In.");
  }

  async function toggleSubscription(key: ProductKey) {
    const nextMap = { ...subs, [key]: !subs[key] };
    setSubs(nextMap);
    fetchQuote(nextMap);
    if (token) {
      await apiFetch(`/api/v1/platform/demo/toggle-subscription?product=${key}&active=${nextMap[key]}`, { method: "POST" }, token);
    }
  }

  function openLegal(tab: LegalTab = "disclosures") {
    setLegalTab(tab);
    setLegalOpen(true);
  }

  function handleSpineStageClick(step: string) {
    setActiveLoopStep(step);
    if (step === "authorize" || step === "independently verify") {
      openEvidenceDrawer();
      return;
    }
    if (activeView === "overview") {
      setActiveView("market");
    }
    const anchorMap: Record<string, string> = {
      detect: "spine-detect",
      investigate: "spine-investigate",
      compare: "spine-compare",
      propose: "spine-propose",
      act: "spine-act",
      measure: "spine-measure",
      recover: "spine-recover",
    };
    const targetId = anchorMap[step];
    if (targetId) {
      setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 90);
    }
  }

  async function generateCheckoutInvoice() {
    if (!token) return;
    const selected = (Object.keys(subs) as ProductKey[]).filter((k) => subs[k]);
    const res = await apiFetch<typeof activeInvoice>(
      "/api/v1/platform/billing/checkout-intent",
      {
        method: "POST",
        body: JSON.stringify({ products: selected, rail: billingRail, billing_cycle: billingCycle }),
      },
      token,
    );
    if (res.ok && res.data) {
      setActiveInvoice(res.data);
      setBillingStatusMsg(`Issued ${res.data.invoice_number} ($${res.data.amount_usd} · Fee $${res.data.processor_fee_estimate_usd}).`);
    } else {
      setBillingStatusMsg(`Checkout error: ${res.error}`);
    }
  }

  async function confirmInvoiceCleared() {
    if (!token || !activeInvoice) return;
    const res = await apiFetch<{ status: string; activated_products: string[]; sha256_seal: string }>(
      `/api/v1/platform/billing/invoices/${encodeURIComponent(activeInvoice.invoice_id)}/confirm-settlement`,
      { method: "POST" },
      token,
    );
    if (res.ok && res.data) {
      setActiveInvoice({ ...activeInvoice, status: res.data.status });
      setSubs({ market: true, treasury: true, business_os: true });
      fetchQuote({ market: true, treasury: true, business_os: true });
      setBillingStatusMsg(`Settlement verified (${res.data.status}) · All selected subscriptions active.`);
    }
  }

  async function handleEnrollMfa() {
    if (!token) return;
    const res = await apiFetch<{ totp_secret: string; recovery_codes: string[]; current_demo_code: string }>(
      "/api/v1/platform/auth/mfa/enroll",
      { method: "POST" },
      token,
    );
    if (res.ok && res.data) {
      setMfaBundle(res.data);
      setMfaInput(res.data.current_demo_code);
      setMfaLog("Generated RFC-6238 TOTP secret + 8 single-use recovery codes.");
    }
  }

  async function handleVerifyMfa() {
    if (!token) return;
    const res = await apiFetch<{ mfa_verified: boolean; method: string; remaining_recovery_codes: number }>(
      "/api/v1/platform/auth/mfa/verify",
      { method: "POST", body: JSON.stringify({ code: mfaInput }) },
      token,
    );
    if (res.ok && res.data) {
      setMfaLog(`Step-up MFA verified via ${res.data.method} (${res.data.remaining_recovery_codes} recovery codes remaining).`);
    } else {
      setMfaLog(`MFA rejected: ${res.error}`);
    }
  }

  async function handleRevokeOtherSessions() {
    if (!token) return;
    const res = await apiFetch<{ revoked_count: number }>("/api/v1/platform/auth/sessions/revoke-others", { method: "POST" }, token);
    if (res.ok && res.data) {
      setMfaLog(`Revoked ${res.data.revoked_count} secondary device session(s); current session preserved.`);
    }
  }

  async function handlePublicVerifyHash() {
    const candidate = (verifyHashInput || rehearsalSha || receipts[0]?.bundle_hash || "").trim();
    const res = await apiFetch<{ verified: boolean; match_source: string; product?: string; notice?: string }>(
      "/api/v1/platform/receipts/verify",
      { method: "POST", body: JSON.stringify({ bundle_hash: candidate }) },
      token,
    );
    if (res.ok && res.data) {
      setVerifyHashLog(`VERIFIED (${res.data.match_source})${res.data.product ? ` · Product: ${res.data.product}` : ""}`);
    } else {
      setVerifyHashLog(`Verification failed: ${res.error}`);
    }
  }

  async function handleTestWebhookAlert() {
    if (!token) return;
    const res = await apiFetch<{ status: string; channel: string; host: string }>(
      "/api/v1/platform/alerts/test-webhook",
      {
        method: "POST",
        body: JSON.stringify({
          webhook_url: webhookUrlInput,
          event_type: "polymarket_shock_alert",
          summary: "BTC/USD causal shock window verified",
          dedup_key: `probe-${Date.now()}`,
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setWebhookLog(`✓ ${res.data.status} -> ${res.data.channel} (${res.data.host})`);
    } else {
      setWebhookLog(`Blocked (HTTP ${res.status}): ${res.error}`);
    }
  }

  const navItems: { key: ActiveView; label: string; tag: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "Executive Overview", tag: "C-Suite", icon: <SparklesIcon className="h-4 w-4" /> },
    { key: "market", label: publicSiteCopy.products.marketIntelligence.name, tag: "Spot 1x", icon: <ChartCandleIcon className="h-4 w-4" /> },
    { key: "research33", label: "Auditable Research Desk", tag: "33 Gold", icon: <ShieldCheckIcon className="h-4 w-4" /> },
    { key: "treasury", label: publicSiteCopy.products.businessTreasury.name, tag: "3 Vaults", icon: <VaultIcon className="h-4 w-4" /> },
    { key: "business_os", label: publicSiteCopy.products.businessOs.name, tag: "OS1–OS7", icon: <LayersIcon className="h-4 w-4" /> },
  ];

  const paletteActions = [
    { label: "Start 60-Second Guided Executive Tour", run: () => goToTourStep(0) },
    { label: "View Public Flagship Showcase", run: () => setShowLanding(true) },
    { label: "Open Executive Overview (C-Suite Command)", run: () => { setShowLanding(false); setActiveView("overview"); } },
    { label: "Open Market Intelligence (Crypto Spot Desk)", run: () => { setShowLanding(false); setActiveView("market"); } },
    { label: "Open Auditable Research Desk (All 33 Gold-Standard Tools)", run: () => { setShowLanding(false); setActiveView("research33"); } },
    { label: "Open Business Treasury (Segregated Vaults)", run: () => { setShowLanding(false); setActiveView("treasury"); } },
    { label: "Open 7-Stage Business OS", run: () => { setShowLanding(false); setActiveView("business_os"); } },
    { label: "Open Evidence & Memory Vault Drawer", run: () => { setShowLanding(false); openEvidenceDrawer(); } },
    { label: `Toggle Theme (Current: ${theme})`, run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
    { label: "Open Role & Session Modal", run: () => setAuthModalOpen(true) },
  ].filter((a) => !paletteQuery.trim() || a.label.toLowerCase().includes(paletteQuery.toLowerCase()));

  const activeNav = navItems.find((n) => n.key === activeView) ?? navItems[0];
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
          onStartTour={() => goToTourStep(0)}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenLegal={openLegal}
          subs={subs}
          onToggleSub={toggleSubscription}
          quote={quote}
        />
      ) : (
        <>
          {/* Precision Single-Row 52px Cockpit Bar (Never Wraps on Desktop) */}
          <header className="sticky top-0 z-30 border-b border-hairline border-line bg-surface/95 backdrop-blur-xl">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTourStep(null);
                    setShowLanding(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-hairline border-line bg-raised px-2.5 py-1 text-type-xs font-medium text-muted transition hover:border-control hover:text-ink"
                >
                  <ArrowLeftIcon className="h-3 w-3" />
                  <span className="hidden sm:inline">Showcase</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("overview")}
                  className="flex shrink-0 items-center gap-2"
                >
                  <BrennaLogoMark className="h-6 w-6" />
                  <span className="hidden font-mono text-type-xs font-bold tracking-[0.18em] text-ink md:inline">BRENNAAI</span>
                </button>
                <span className="hidden text-line lg:inline">/</span>
                <span className="hidden truncate text-type-xs font-medium text-muted lg:inline">{activeNav.label}</span>
              </div>

              {/* Center Command Search Trigger */}
              <button
                type="button"
                onClick={() => {
                  setPaletteQuery("");
                  setPaletteOpen(true);
                }}
                className="hidden w-64 items-center justify-between rounded-full border border-hairline border-line bg-raised px-3.5 py-1.5 text-type-xs text-muted transition hover:border-control hover:text-ink md:flex lg:w-80"
              >
                <span className="flex items-center gap-2 truncate">
                  <SearchIcon />
                  <span>Search pairs, vaults, OS...</span>
                </span>
                <kbd className="rounded border border-hairline border-line bg-surface px-1.5 py-0.5 font-mono text-[10px]">Ctrl K</kbd>
              </button>

              {/* Right Compact Telemetry + Controls */}
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="hidden items-center gap-1.5 rounded-full border border-hairline border-verified-border bg-verified-surface px-2.5 py-1 font-mono text-[11px] tabular-nums text-verified xl:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent-emerald" />
                  BTC $96,420 · +2.8%
                </span>
                <button
                  type="button"
                  onClick={() => goToTourStep(0)}
                  className="hidden items-center gap-1 rounded-full border border-hairline border-accent-champagne/50 bg-raised px-2.5 py-1 text-type-xs font-medium text-accent-champagne transition hover:border-accent-champagne sm:inline-flex"
                >
                  <PlayIcon className="h-3 w-3" />
                  Tour
                </button>
                <button
                  type="button"
                  onClick={openEvidenceDrawer}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-line bg-raised px-3 py-1 text-type-xs font-medium text-ink transition hover:border-accent-champagne"
                >
                  <ShieldCheckIcon className="h-3.5 w-3.5 text-accent-emerald" />
                  <span className="hidden sm:inline">Audit Vault</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                  aria-label="Toggle theme"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-hairline border-line bg-surface text-muted transition hover:text-ink"
                >
                  {theme === "dark" ? <SunIcon /> : <MoonIcon />}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-control bg-raised px-2.5 py-1 text-type-xs font-medium text-ink transition hover:border-accent-emerald"
                >
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-accent-emerald font-mono text-[9px] font-bold text-canvas">
                    AM
                  </span>
                  <span className="hidden lg:inline">
                    {token && sessionInfo ? `${sessionInfo.displayName}` : "Sign In"}
                  </span>
                </button>
              </div>
            </div>
          </header>

          {/* Open-Canvas Architectural Cockpit Grid (Matches Showcase Atmosphere) */}
          <div className="bg-grid-architectural relative min-h-[calc(100vh-3.5rem)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-80 max-w-6xl rounded-full blur-3xl"
              style={{
                background:
                  "radial-gradient(circle, rgb(var(--color-emerald) / 0.11) 0%, rgb(var(--color-champagne) / 0.05) 48%, transparent 72%)",
              }}
            />
            <div className="relative mx-auto grid max-w-[1440px] gap-6 px-4 py-6 lg:grid-cols-[220px_1fr] lg:px-6">
              <aside className="space-y-4">
                <nav aria-label="Workspace navigation" className="flex flex-wrap gap-1.5 lg:flex-col">
                  {navItems.map((item) => {
                    const active = activeView === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setActiveView(item.key)}
                        className={`flex items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2.5 text-left text-type-xs transition-all duration-200 ${
                          active
                            ? "border-accent-emerald bg-surface/95 text-ink shadow-lg"
                            : "border-line/70 bg-surface/60 text-muted backdrop-blur hover:border-control hover:text-ink"
                        }`}
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <span className={active ? "text-accent-emerald" : "text-muted"}>{item.icon}</span>
                          <span>{item.label}</span>
                        </span>
                        <span className="font-mono text-[10px] text-accent-champagne">{item.tag}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/90 p-4 text-type-xs space-y-2.5 backdrop-blur">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-muted">9-Stage Spine</span>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-accent-emerald" title="Interactive jump links" />
                  </div>
                  <p className="text-[10px] text-muted">Click any stage to jump to its live control</p>
                  <div className="grid grid-cols-3 gap-1 font-mono text-[11px] lg:grid-cols-1">
                    {publicSiteCopy.closedLoop.steps.map((step, i) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => handleSpineStageClick(step)}
                        className={`group flex w-full cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition ${
                          activeLoopStep === step
                            ? "border-accent-emerald/70 bg-verified-surface font-semibold text-verified shadow-sm"
                            : "border-transparent text-muted hover:border-control hover:bg-raised hover:text-ink"
                        }`}
                      >
                        <span className="truncate capitalize">{step}</span>
                        <span className="ml-1 shrink-0 text-[9px] opacity-80 group-hover:text-accent-champagne">
                          0{i + 1} ↗
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              <main className="min-w-0 space-y-6 pb-20">
                {activeView === "overview" && (
                  <div className="space-y-6">
                    {/* C-Suite Command Hero + Posture Ring */}
                    <section
                      className="card-specular grid items-center gap-6 rounded-2xl border border-hairline border-line bg-surface/95 p-7 backdrop-blur lg:grid-cols-12"
                      style={{
                        backgroundImage:
                          "radial-gradient(circle at top right, rgb(var(--color-emerald) / 0.14), transparent 55%)",
                      }}
                    >
                      <div className="space-y-3.5 lg:col-span-8">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-accent-champagne/50 bg-raised px-3 py-1 font-mono text-type-xs text-accent-champagne">
                          <ShieldCheckIcon className="h-3.5 w-3.5" />
                          C-SUITE COMMAND BRIEFING
                        </span>
                        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                          Unified Autonomous Governance Posture
                        </h1>
                        <p className="max-w-2xl text-type-sm text-muted">
                          All three engines are online in deterministic sandbox mode: $100,000.00 unlevered spot desk, $1,510.00 across 3 segregated USDC vaults, and 7-stage Business OS receipt enforcement.
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setActiveView("market")}
                            className="inline-flex items-center gap-1.5 rounded-full bg-accent-emerald px-5 py-2.5 text-type-xs font-semibold text-canvas shadow-lg transition hover:opacity-90"
                          >
                            Open Crypto Desk
                            <ArrowRightIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveView("research33")}
                            className="rounded-full border border-hairline border-accent-emerald/60 bg-verified-surface px-5 py-2.5 text-type-xs font-semibold text-verified transition hover:border-accent-emerald"
                          >
                            Auditable Research Desk (33)
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveView("treasury")}
                            className="rounded-full border border-hairline border-control bg-raised px-5 py-2.5 text-type-xs font-semibold text-ink transition hover:border-accent-champagne"
                          >
                            Inspect Treasury Vaults
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveView("business_os")}
                            className="rounded-full border border-hairline border-control bg-raised px-5 py-2.5 text-type-xs font-semibold text-ink transition hover:border-accent-emerald"
                          >
                            Open Business OS
                          </button>
                        </div>
                      </div>

                      {/* SVG Governance Health Score Ring */}
                      <div className="flex items-center justify-center rounded-2xl border border-hairline border-line bg-raised/90 p-5 lg:col-span-4">
                        <div className="flex items-center gap-4">
                          <svg viewBox="0 0 84 84" className="h-20 w-20 shrink-0" aria-label="Governance health score 98.4%">
                            <circle cx="42" cy="42" r="34" fill="none" stroke="rgb(var(--color-line))" strokeWidth="6" />
                            <circle
                              cx="42"
                              cy="42"
                              r="34"
                              fill="none"
                              stroke="rgb(var(--color-emerald))"
                              strokeWidth="6"
                              strokeDasharray="210 214"
                              strokeLinecap="round"
                              transform="rotate(-90 42 42)"
                            />
                            <text x="42" y="46" textAnchor="middle" className="fill-ink font-sans text-sm font-bold">
                              98.4%
                            </text>
                          </svg>
                          <div className="text-type-xs">
                            <div className="font-semibold text-ink">Policy Integrity</div>
                            <div className="mt-0.5 text-muted">1.0x Spot Lock</div>
                            <div className="font-mono text-[11px] text-verified">SHA-256 Verified</div>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 4 KPI Telemetry Cards */}
                    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
                        <div className="text-type-xs uppercase tracking-wider text-muted">Entitled Suite</div>
                        <div className="mt-2 flex items-baseline justify-between tabular-nums">
                          <span className="font-sans text-2xl font-semibold tracking-tight text-ink">{activeCount} of 3</span>
                          <span className="font-mono text-type-xs text-accent-emerald">Modular</span>
                        </div>
                      </div>
                      <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
                        <div className="text-type-xs uppercase tracking-wider text-muted">Crypto Coverage</div>
                        <div className="mt-2 flex items-baseline justify-between tabular-nums">
                          <span className="font-sans text-2xl font-semibold tracking-tight text-ink">6 Spot Pairs</span>
                          <span className="font-mono text-type-xs text-accent-champagne">1.0x Cap</span>
                        </div>
                      </div>
                      <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
                        <div className="text-type-xs uppercase tracking-wider text-muted">Treasury Capital</div>
                        <div className="mt-2 flex items-baseline justify-between tabular-nums">
                          <span className="font-sans text-2xl font-semibold tracking-tight text-ink">$1,510.00</span>
                          <span className="font-mono text-type-xs text-verified">3 Vaults</span>
                        </div>
                      </div>
                      <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
                        <div className="text-type-xs uppercase tracking-wider text-muted">Active Spine Stage</div>
                        <div className="mt-2 flex items-baseline justify-between tabular-nums">
                          <span className="font-sans text-2xl font-semibold capitalize tracking-tight text-ink">{activeLoopStep}</span>
                          <span className="font-mono text-type-xs text-accent-emerald">Live</span>
                        </div>
                      </div>
                    </section>

                    {/* Live 3-Product Bundle Configurator */}
                    <section className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
                        <div>
                          <h2 className="font-semibold text-ink">Modular Enterprise Licensing &amp; Live Bundle Quote</h2>
                          <p className="text-type-xs text-muted">
                            Toggle any product independently. Activating all three applies an automatic 10% bundle discount.
                          </p>
                        </div>
                        {quote && (
                          <div className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-4 py-1.5 font-mono text-type-xs font-semibold tabular-nums text-verified">
                            Live Quote: ${quote.total_usd ?? quote.monthly_total_usd ?? "0.00"}/mo
                            {quote.discount_percent ? ` (${quote.discount_percent}% Bundle Savings)` : ""}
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
                          <div key={key} className="flex flex-col justify-between rounded-xl border border-hairline border-line bg-raised p-5">
                            <div>
                              <div className="flex items-baseline justify-between gap-2">
                                <h3 className="font-semibold text-ink">{card.name}</h3>
                                <span className="font-sans text-base font-semibold tabular-nums text-accent-emerald">{card.testPrice}</span>
                              </div>
                              <p className="mt-2 text-type-xs text-muted">{card.description}</p>
                              <p className="mt-2 text-[11px] text-muted">{card.scope}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleSubscription(key)}
                              className={`mt-4 w-full rounded-full border border-hairline px-3 py-2 text-type-xs font-semibold transition ${
                                subs[key]
                                  ? "border-verified-border bg-verified-surface text-verified"
                                  : "border-control bg-surface text-ink"
                              }`}
                            >
                              {subs[key] ? "Active in Plan (Click to Toggle)" : "Canceled (Click to Enable)"}
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Self-Sufficient Zero-Fee Checkout & Invoice Console */}
                      <div className="rounded-xl border border-hairline border-line bg-raised p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent-champagne">
                              Self-Sufficient Compliant Monetization Engine
                            </div>
                            <h3 className="font-semibold text-ink">
                              Generate $0-Fee Direct ACH Invoice, 0% Self-Hosted BTCPay, or Stripe Checkout
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {(["monthly", "annual"] as const).map((cyc) => (
                              <button
                                key={cyc}
                                type="button"
                                onClick={() => setBillingCycle(cyc)}
                                className={`rounded-full border border-hairline px-3 py-1 font-mono text-[11px] transition ${
                                  billingCycle === cyc
                                    ? "border-accent-emerald bg-verified-surface text-verified"
                                    : "border-line bg-surface text-muted hover:text-ink"
                                }`}
                              >
                                {cyc === "monthly" ? "Monthly" : "Annual (-15%)"}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-3">
                          {(
                            [
                              ["ach_direct", "$0 Direct B2B ACH / Wire", "$0.00 fee · 100% Free & Compliant"],
                              ["btcpay_self_hosted", "0% Self-Hosted BTCPay", "0% processor fee · USDC / BTC"],
                              ["stripe_card", "Stripe Card Checkout", "2.9% + $0.30 · Self-Serve Cards"],
                            ] as const
                          ).map(([railKey, title, sub]) => (
                            <button
                              key={railKey}
                              type="button"
                              onClick={() => setBillingRail(railKey)}
                              className={`rounded-xl border border-hairline p-3 text-left transition ${
                                billingRail === railKey
                                  ? "border-accent-emerald bg-surface text-ink"
                                  : "border-line bg-surface/50 text-muted hover:text-ink"
                              }`}
                            >
                              <div className="text-type-xs font-semibold">{title}</div>
                              <div className="mt-0.5 font-mono text-[10px] text-accent-champagne">{sub}</div>
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={generateCheckoutInvoice}
                            className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow transition hover:opacity-90"
                          >
                            Generate Compliant Checkout / Invoice →
                          </button>
                          {activeInvoice && (
                            <button
                              type="button"
                              onClick={downloadPrintableInvoice}
                              className="rounded-full border border-hairline border-control bg-surface px-4 py-2 text-type-xs font-semibold text-ink transition hover:border-accent-emerald"
                            >
                              Download Printable B2B Invoice (.html)
                            </button>
                          )}
                          {activeInvoice && activeInvoice.status !== "settled_active" && (
                            <button
                              type="button"
                              onClick={confirmInvoiceCleared}
                              className="rounded-full border border-hairline border-accent-champagne bg-surface px-4 py-2 text-type-xs font-semibold text-accent-champagne transition hover:bg-raised"
                            >
                              Simulate Cleared Settlement &amp; Activate Entitlements
                            </button>
                          )}
                        </div>

                        {billingStatusMsg && (
                          <div className="font-mono text-type-xs text-verified">{billingStatusMsg}</div>
                        )}

                        {activeInvoice && (
                          <div className="rounded-xl border border-hairline border-verified-border/60 bg-surface p-3.5 font-mono text-[11px] space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-ink">
                                {activeInvoice.invoice_number} · ${activeInvoice.amount_usd} ({activeInvoice.billing_cycle}) · Est. Processor Fee: ${activeInvoice.processor_fee_estimate_usd}
                              </span>
                              <span className="rounded-full bg-verified-surface px-2.5 py-0.5 text-verified">
                                {activeInvoice.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                              <span>Remittance Memo: {activeInvoice.remittance_memo}</span>
                              <CopyButton value={activeInvoice.remittance_memo} label="Copy Memo" />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                              <span>SHA-256 Seal: {activeInvoice.sha256_seal.slice(0, 24)}…</span>
                              <CopyButton value={activeInvoice.sha256_seal} label="Copy Seal" />
                            </div>
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {activeView !== "overview" && (
                  <div className="space-y-6">
                    {/* Atmospheric Workspace Hero Banner (Matches Showcase Page Craft) */}
                    <section
                      className="card-specular flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline border-line bg-surface/95 px-6 py-5 backdrop-blur"
                      style={{
                        backgroundImage:
                          "radial-gradient(circle at top right, rgb(var(--color-emerald) / 0.14), rgb(var(--color-champagne) / 0.05) 45%, transparent 70%)",
                      }}
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-hairline border-accent-emerald/45 bg-raised text-accent-emerald shadow-md">
                          {activeNav.icon}
                        </span>
                        <div>
                          <div className="font-mono text-[11px] uppercase tracking-widest text-accent-champagne">
                            {activeView === "market"
                              ? "Institutional Spot Desk · 1.0x Unlevered Policy"
                              : activeView === "research33"
                                ? "Gold-Standard Auditable Research · 33 Capabilities"
                                : activeView === "treasury"
                                  ? "Ring-Fenced Custody · 3 Segregated USDC Vaults"
                                  : "Autonomous Operations · 7-Stage Execution Spine"}
                          </div>
                          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{activeNav.label}</h1>
                        </div>
                      </div>
                      {(() => {
                        const entitled = activeView === "research33" ? subs.market : subs[activeView];
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border border-hairline px-3.5 py-1.5 font-mono text-type-xs ${
                              entitled
                                ? "border-verified-border bg-verified-surface text-verified"
                                : "border-denied-border bg-denied-surface text-denied"
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${entitled ? "bg-accent-emerald" : "bg-denied"}`} />
                            {entitled ? "Entitled · Policy Verified" : "Subscription Paused (HTTP 403)"}
                          </span>
                        );
                      })()}
                    </section>

                    {activeView === "market" && <MarketWorkspace token={token} onLoopStep={setActiveLoopStep} />}
                    {activeView === "research33" && <Research33Lab token={token} onLoopStep={setActiveLoopStep} />}
                    {activeView === "treasury" && (
                      <TreasuryWorkspace token={token} onLoopStep={setActiveLoopStep} activeSpineStep={activeLoopStep} />
                    )}
                    {activeView === "business_os" && (
                      <BusinessOsWorkspace token={token} onLoopStep={setActiveLoopStep} activeSpineStep={activeLoopStep} />
                    )}
                  </div>
                )}

                {/* Cockpit Compliance & Disclosures Footer */}
                <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline border-line bg-surface/80 px-5 py-3 text-[11px] text-muted backdrop-blur">
                  <span>Non-custodial analytics &amp; 1.0x simulated execution · Not investment, legal, or tax advice.</span>
                  <div className="flex flex-wrap items-center gap-3 font-medium">
                    <button type="button" onClick={() => openLegal("disclosures")} className="hover:text-ink">
                      Risk Notice
                    </button>
                    <button type="button" onClick={() => openLegal("terms")} className="hover:text-ink">
                      Terms
                    </button>
                    <button type="button" onClick={() => openLegal("privacy")} className="hover:text-ink">
                      Privacy &amp; RLS
                    </button>
                    <button type="button" onClick={() => openLegal("refunds")} className="hover:text-ink">
                      Billing &amp; Refunds
                    </button>
                    <button type="button" onClick={() => openLegal("data")} className="hover:text-ink">
                      Data Attribution
                    </button>
                  </div>
                </footer>
              </main>
            </div>
          </div>
        </>
      )}

      {/* Floating Presenter Bar for 60-Second Guided Executive Tour */}
      {tourStep !== null && TOUR_STEPS[tourStep] && (
        <div className="fixed inset-x-0 bottom-4 z-50 mx-auto max-w-2xl px-4">
          <div className="card-specular rounded-2xl border border-hairline border-accent-champagne/60 bg-surface/95 p-4 backdrop-blur-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-type-xs font-bold text-accent-champagne">
                {TOUR_STEPS[tourStep].title}
              </span>
              <button
                type="button"
                onClick={() => goToTourStep(null)}
                className="text-type-xs text-muted hover:text-ink"
              >
                End Tour ✕
              </button>
            </div>
            <p className="text-type-xs text-ink">{TOUR_STEPS[tourStep].caption}</p>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={tourStep === 0}
                onClick={() => goToTourStep(tourStep - 1)}
                className="rounded-full border border-hairline border-line bg-raised px-3 py-1 text-type-xs text-muted disabled:opacity-40"
              >
                ← Previous
              </button>
              <button
                type="button"
                onClick={() => (tourStep < TOUR_STEPS.length - 1 ? goToTourStep(tourStep + 1) : goToTourStep(null))}
                className="inline-flex items-center gap-1 rounded-full bg-accent-emerald px-4 py-1 text-type-xs font-semibold text-canvas"
              >
                {tourStep < TOUR_STEPS.length - 1 ? "Next Step →" : "Finish Tour ✓"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Slide-Over Evidence & Memory Vault Drawer */}
      {drawerOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-md overflow-y-auto border-l border-hairline border-line bg-surface p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-3">
              <div>
                <h2 className="font-semibold text-ink">Cryptographic Audit &amp; Memory Vault</h2>
                <p className="text-type-xs text-muted">Immutable SHA-256 receipts &amp; versioned ACL memory</p>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} className="rounded-full border border-hairline border-line px-3 py-1 text-type-xs text-muted hover:text-ink">
                Close
              </button>
            </div>

            <div className="space-y-3 rounded-xl border border-hairline border-line bg-raised p-4 text-type-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-accent-champagne">Boardroom Audit Pack</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={downloadSealedSvgCard}
                    className="rounded-full border border-hairline border-accent-champagne/60 bg-surface px-3 py-1 font-medium text-accent-champagne"
                  >
                    Sealed SVG Card
                  </button>
                  <button
                    type="button"
                    onClick={exportAuditPack}
                    className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-3 py-1 font-medium text-verified"
                  >
                    Export JSON Pack
                  </button>
                </div>
              </div>
              {rehearsalSha && (
                <div className="space-y-1.5 border-t border-hairline border-line/60 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Treasury Rehearsal SHA-256</span>
                    <CopyButton value={rehearsalSha} />
                  </div>
                  <div className="break-all font-mono text-[11px] text-ink">{rehearsalSha}</div>
                </div>
              )}
              <div className="font-mono text-[11px] text-muted">Platform Receipts Recorded: {receipts.length}</div>
              {receipts.slice(0, 4).map((r) => (
                <div key={r.id} className="rounded-lg border border-hairline border-line bg-surface p-2.5 font-mono text-[11px] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-ink">{r.product} · {r.action_id.slice(0, 8)}…</span>
                    <CopyButton value={r.bundle_hash} label="Copy Hash" />
                  </div>
                  <div className="truncate text-accent-emerald">{r.bundle_hash}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 rounded-xl border border-hairline border-line bg-raised p-4 text-type-xs">
              <div className="font-semibold text-ink">Versioned Institutional Memory (ACL: Partner / Admin)</div>
              <input
                type="text"
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                aria-label="Memory key"
                className="w-full rounded-xl border border-hairline border-control bg-surface px-3 py-1.5 font-mono text-type-xs text-ink"
              />
              <textarea
                rows={3}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                aria-label="Memory content"
                className="w-full rounded-xl border border-hairline border-control bg-surface p-2.5 text-type-xs text-ink"
              />
              <button
                type="button"
                onClick={saveMemoryVersion}
                className="rounded-full bg-accent-emerald px-4 py-1.5 font-semibold text-canvas shadow"
              >
                Commit New Memory Version
              </button>
              {memLog && <div className="font-mono text-[11px] text-accent-champagne">{memLog}</div>}
              {memResult && (
                <div className="rounded-lg border border-hairline border-line bg-surface p-2.5 font-mono text-[11px]">
                  <span className="rounded bg-verified-surface px-1.5 py-0.5 text-verified">v{memResult.version}</span> ·{" "}
                  {memResult.provenance}: {memResult.content}
                </div>
              )}
            </div>

            {/* Public SHA-256 Receipt Verifier */}
            <div className="space-y-2.5 rounded-xl border border-hairline border-line bg-raised p-4 text-type-xs">
              <div className="font-semibold text-ink">Public SHA-256 Receipt &amp; Chain Verifier</div>
              <input
                type="text"
                value={verifyHashInput}
                onChange={(e) => setVerifyHashInput(e.target.value)}
                placeholder="Paste 64-char SHA-256 hash (or verify latest)..."
                aria-label="SHA-256 receipt hash"
                className="w-full rounded-xl border border-hairline border-control bg-surface px-3 py-1.5 font-mono text-[11px] text-ink"
              />
              <button
                type="button"
                onClick={handlePublicVerifyHash}
                className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-3.5 py-1.5 font-medium text-verified"
              >
                Verify Cryptographic Digest
              </button>
              {verifyHashLog && <div className="font-mono text-[11px] text-verified">{verifyHashLog}</div>}
            </div>

            {/* SSRF-Protected Alert Webhook Dispatcher */}
            <div className="space-y-2.5 rounded-xl border border-hairline border-line bg-raised p-4 text-type-xs">
              <div className="font-semibold text-ink">SSRF-Hardened Alert Webhook Dispatcher</div>
              <input
                type="url"
                value={webhookUrlInput}
                onChange={(e) => setWebhookUrlInput(e.target.value)}
                aria-label="Alert webhook URL"
                className="w-full rounded-xl border border-hairline border-control bg-surface px-3 py-1.5 font-mono text-[11px] text-ink"
              />
              <button
                type="button"
                onClick={handleTestWebhookAlert}
                className="rounded-full border border-hairline border-control bg-surface px-3.5 py-1.5 font-medium text-ink hover:border-accent-champagne"
              >
                Test Alert Dispatch (Blocks Private/Metadata IPs)
              </button>
              {webhookLog && <div className="font-mono text-[11px] text-accent-champagne">{webhookLog}</div>}
            </div>
          </div>
        </div>
      )}

      {/* Searchable Command Palette */}
      {paletteOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24 backdrop-blur-sm">
          <div className="card-specular w-full max-w-lg rounded-2xl border border-hairline border-line bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-2">
              <span className="text-type-sm font-semibold">Executive Command Menu</span>
              <button type="button" onClick={() => setPaletteOpen(false)} className="text-type-xs text-muted">
                Esc
              </button>
            </div>
            <input
              type="search"
              autoFocus
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              placeholder="Jump to workspace, tour, audit vault, theme..."
              aria-label="Command palette search"
              className="w-full rounded-full border border-hairline border-control bg-raised px-4 py-2 text-type-xs text-ink"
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
                  className="block w-full rounded-xl px-3.5 py-2 text-left text-type-xs transition hover:bg-raised"
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Role & Session Modal */}
      {authModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24 backdrop-blur-sm">
          <div className="card-specular w-full max-w-md rounded-2xl border border-hairline border-line bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-hairline border-line pb-2.5">
              <span className="text-type-sm font-semibold">Executive Session &amp; Role Access</span>
              <button type="button" onClick={() => setAuthModalOpen(false)} className="text-type-xs text-muted">
                Close
              </button>
            </div>
            {sessionInfo && (
              <div className="rounded-xl border border-hairline border-line bg-raised p-3.5 text-type-xs space-y-1">
                <div className="font-semibold text-ink">{sessionInfo.displayName} · {sessionInfo.title}</div>
                <div className="font-mono text-[11px] text-muted">{sessionInfo.email} · Role: {sessionInfo.role}</div>
              </div>
            )}
            <form onSubmit={handlePasswordLogin} className="space-y-2.5">
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="Corporate Email"
                aria-label="Login email"
                className="w-full rounded-xl border border-hairline border-control bg-raised px-3.5 py-2 text-type-xs text-ink"
              />
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Passphrase"
                aria-label="Login password"
                className="w-full rounded-xl border border-hairline border-control bg-raised px-3.5 py-2 text-type-xs text-ink"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas shadow"
                >
                  Authenticate
                </button>
                <button
                  type="button"
                  onClick={bootstrapDemoSession}
                  className="rounded-full border border-hairline border-control bg-raised px-4 py-1.5 text-type-xs text-ink"
                >
                  Partner Preset Sign-In
                </button>
                {token && (
                  <button
                    type="button"
                    onClick={signOut}
                    className="rounded-full border border-hairline border-denied-border bg-denied-surface px-4 py-1.5 text-type-xs text-denied"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </form>
            {loginStatus && <p className="font-mono text-type-xs text-muted">{loginStatus}</p>}

            {/* Step-Up TOTP MFA + Recovery Codes + Session Revocation */}
            <div className="space-y-2.5 border-t border-hairline border-line pt-3 text-type-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">TOTP MFA &amp; Active Device Sessions</span>
                <button
                  type="button"
                  onClick={handleRevokeOtherSessions}
                  className="rounded-full border border-hairline border-line bg-raised px-2.5 py-1 font-mono text-[10px] text-muted hover:text-ink"
                >
                  Revoke Other Devices
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleEnrollMfa}
                  className="rounded-full border border-hairline border-control bg-raised px-3 py-1 font-medium text-ink hover:border-accent-emerald"
                >
                  Enroll TOTP + 8 Recovery Codes
                </button>
                {mfaBundle && (
                  <>
                    <input
                      type="text"
                      value={mfaInput}
                      onChange={(e) => setMfaInput(e.target.value)}
                      aria-label="TOTP or recovery code"
                      className="w-32 rounded-full border border-hairline border-control bg-raised px-3 py-1 font-mono text-[11px] text-ink"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyMfa}
                      className="rounded-full bg-accent-emerald px-3 py-1 font-semibold text-canvas"
                    >
                      Verify MFA
                    </button>
                  </>
                )}
              </div>
              {mfaBundle && (
                <div className="rounded-xl border border-hairline border-line bg-raised p-2.5 font-mono text-[10px] text-muted">
                  <div>Secret: {mfaBundle.totp_secret}</div>
                  <div className="mt-1 text-ink">Recovery: {mfaBundle.recovery_codes.slice(0, 4).join(" · ")}</div>
                </div>
              )}
              {mfaLog && <div className="font-mono text-[11px] text-verified">{mfaLog}</div>}
            </div>
          </div>
        </div>
      )}

      <LegalDisclosuresModal open={legalOpen} initialTab={legalTab} onClose={() => setLegalOpen(false)} />
    </div>
  );
}
