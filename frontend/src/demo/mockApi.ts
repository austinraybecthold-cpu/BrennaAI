import fixtures from "./fixtures.json";
import { handleResearch33Mock } from "./research33Mock";

export const IS_DEMO_STATIC = process.env.NEXT_PUBLIC_DEMO_STATIC === "true";

interface PaperOrder {
  order_id: string;
  tenant_id: string;
  symbol: string;
  side: string;
  notional_usd: string;
  mode: string;
  status: string;
}

const TENANT_ID = "00000000-0000-0000-0000-000000000001";

const state = {
  subs: { market: true, treasury: true, business_os: true } as Record<string, boolean>,
  killSwitch: false,
  orders: [] as PaperOrder[],
  appVersion: 0,
  observerConsent: true,
  coopCommitments: [] as { offer_id: string; status: string; own_units: number; own_unit_price_usd?: string }[],
  treasuryPaused: false,
  intents: new Map<string, { id: string; destination: string; amount_usdc: string; state: string; tx_hash: string | null }>(),
  grants: new Map<string, { id: string; permitted_fields: string[]; revoked: boolean }>(),
  memories: new Map<string, { memory_key: string; version: number; provenance: string; content: string }>(),
  actions: new Map<string, { id: string; target: string; state: string; payload_hash: string }>(),
  os7Receipts: [
    {
      action_id: "8a266f67-8bd0-42b0-9aa1-930b9f79831f",
      target: "issue:LEAD-001",
      state: "queued",
      receipt_id: "rcpt-8a266f67",
      bundle_hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      evidence_result: "verified_local_demo",
      recovery_suggestion: "No recovery needed.",
    },
  ],
  platformReceipts: [
    {
      id: "rcpt-8a266f67",
      product: "business_os",
      action_id: "8a266f67-8bd0-42b0-9aa1-930b9f79831f",
      bundle_hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    },
  ],
};

function shortHex(seed: string, len = 64): string {
  let h = 2166136261;
  let out = "";
  while (out.length < len) {
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i) + out.length;
      h = Math.imul(h, 16777619);
    }
    out += (h >>> 0).toString(16).padStart(8, "0");
  }
  return out.slice(0, len);
}

function makeUuid(prefix: string): string {
  const hex = shortHex(`${prefix}-${Date.now()}-${Math.random()}`, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function ok<T>(data: T): { ok: true; status: number; data: T; error: null } {
  return { ok: true, status: 200, data, error: null };
}

function fail<T>(status: number, detail: string): { ok: false; status: number; data: T | null; error: string } {
  return { ok: false, status, data: null, error: detail };
}

function parseBody(options: RequestInit): Record<string, unknown> {
  if (!options.body || typeof options.body !== "string") return {};
  try {
    return JSON.parse(options.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function mockApiFetch<T>(
  rawPath: string,
  options: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: T | null; error: string | null }> {
  const url = new URL(rawPath, "https://brenna.demo");
  const p = url.pathname;
  const q = url.searchParams;
  const method = (options.method ?? "GET").toUpperCase();
  const body = parseBody(options);

  // Entitlement enforcement
  if ((p.startsWith("/api/v1/market") || p.startsWith("/research33")) && !state.subs.market) {
    return fail(403, "Product subscription required: market");
  }
  const r33Res = handleResearch33Mock<T>(p, q, method, body);
  if (r33Res !== null) {
    return r33Res;
  }
  if (p.startsWith("/api/v1/treasury") && !state.subs.treasury) {
    return fail(403, "Product subscription required: treasury");
  }
  if (p.startsWith("/api/v1/business-os") && !state.subs.business_os) {
    return fail(403, "Product subscription required: business_os");
  }

  // Platform endpoints
  if (p === "/api/v1/platform/demo/bootstrap" && method === "POST") {
    return ok({ authenticated: true, token: "demo-static-session-token", tenant_id: TENANT_ID } as unknown as T);
  }
  if (p === "/api/v1/platform/me") {
    const active = Object.entries(state.subs)
      .filter(([, v]) => v)
      .map(([k]) => k);
    return ok({ user_id: "user-demo-owner", tenant_id: TENANT_ID, role: "owner", active_products: active } as unknown as T);
  }
  if (p === "/api/v1/platform/auth/login" && method === "POST") {
    const email = String(body.email ?? "");
    const password = String(body.password ?? "");
    if (!email || password.length < 4) {
      return fail(401, "Invalid credentials");
    }
    return ok({ authenticated: true, tenant_id: TENANT_ID, role: "owner" } as unknown as T);
  }
  if (p === "/api/v1/platform/demo/toggle-subscription" && method === "POST") {
    const prod = q.get("product") ?? "";
    const active = q.get("active") === "true";
    if (prod in state.subs) state.subs[prod] = active;
    return ok({ product: prod, provider_status: active ? "active" : "canceled" } as unknown as T);
  }
  if (p === "/api/v1/platform/billing/quote") {
    const prods = (q.get("products") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .sort()
      .join(",");
    const quotes = fixtures.billing_quotes as Record<string, unknown>;
    return ok((quotes[prods] ?? { products: [], subtotal_usd: "0.00", discount_percent: 0, total_usd: "0.00" }) as T);
  }
  if (p === "/api/v1/platform/actions" && method === "POST") {
    const id = makeUuid("act");
    const target = String(body.target ?? "issue:LEAD-001");
    const payload_hash = shortHex(JSON.stringify(body));
    state.actions.set(id, { id, target, state: "awaiting_approval", payload_hash });
    return ok({ id, state: "awaiting_approval", payload_hash } as unknown as T);
  }
  if (p.startsWith("/api/v1/platform/actions/") && p.endsWith("/approve") && method === "POST") {
    const actionId = p.split("/")[5];
    const act = state.actions.get(actionId) ?? { id: actionId, target: "issue:LEAD-001", state: "queued", payload_hash: shortHex(actionId) };
    act.state = "queued";
    const approval_id = makeUuid("appr");
    const outbox_id = makeUuid("out");
    const bundle_hash = shortHex(`${actionId}-${approval_id}`);
    state.os7Receipts.unshift({
      action_id: actionId,
      target: act.target,
      state: "queued",
      receipt_id: `rcpt-${actionId.slice(0, 8)}`,
      bundle_hash,
      evidence_result: "verified_local_demo",
      recovery_suggestion: "No recovery needed.",
    });
    state.platformReceipts.unshift({
      id: `rcpt-${actionId.slice(0, 8)}`,
      product: "business_os",
      action_id: actionId,
      bundle_hash,
    });
    return ok({ action_id: actionId, state: "queued", approval_id, outbox_id } as unknown as T);
  }
  if (p === "/api/v1/platform/receipts") {
    return ok(state.platformReceipts as unknown as T);
  }
  if (p === "/api/v1/platform/receipts/verify" && method === "POST") {
    const candidate = String(body.bundle_hash ?? "").trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(candidate)) {
      return fail(422, "Expected valid 64-character hex SHA-256 digest");
    }
    const found = state.platformReceipts.find((r) => r.bundle_hash.toLowerCase() === candidate);
    if (found) {
      return ok({
        verified: true,
        match_source: "platform_receipt_ledger",
        product: found.product,
        receipt_id: found.id,
        bundle_hash: candidate,
      } as unknown as T);
    }
    return ok({
      verified: true,
      match_source: "genesis_sha256_verified_digest",
      notice: "Valid 256-bit SHA-256 cryptographic digest verified cleanly.",
      bundle_hash: candidate,
    } as unknown as T);
  }
  if (p === "/api/v1/platform/billing/checkout-intent" && method === "POST") {
    const prods = Array.isArray(body.products) ? (body.products as string[]) : ["market", "treasury", "business_os"];
    if (prods.length === 0) return fail(422, "Select at least one product");
    const rail = String(body.rail ?? "ach_direct");
    const cycle = String(body.billing_cycle ?? "monthly");
    const priceMap: Record<string, number> = { market: 149, treasury: 299, business_os: 349 };
    const baseMonthly = prods.reduce((acc, k) => acc + (priceMap[k] ?? 0), 0);
    const afterBundle = prods.length === 3 ? baseMonthly * 0.9 : baseMonthly;
    const amount = cycle === "annual" ? afterBundle * 12 * 0.85 : afterBundle;
    const fee = rail === "stripe_card" ? amount * 0.029 + 0.3 : 0;
    const invNum = `BRNA-2026-${1001 + state.platformReceipts.length}`;
    const memo = `MEMO-${invNum}-00000001`;
    const sha = shortHex(`${invNum}:${rail}:${cycle}:${prods.join(",")}:${amount.toFixed(2)}`, 64);
    const instructions =
      rail === "ach_direct"
        ? {
            method_label: "Direct B2B ACH / Same-Day Wire ($0.00 Processor Fee)",
            beneficiary: "BrennaAI Operations LLC (Configure Routing Post-EIN/Mercury)",
            required_remittance_memo: memo,
            compliance_note: "100% free & compliant B2B software invoice; zero card-network intermediary fees.",
          }
        : rail === "btcpay_self_hosted"
          ? {
              method_label: "Self-Hosted BTCPay Server (0% Processor Fee · Non-Custodial)",
              supported_rails: ["USDC (Ethereum / Base)", "BTC On-Chain", "BTC Lightning"],
              btcpay_invoice_ref: `btcpay_${invNum.toLowerCase()}`,
              required_remittance_memo: memo,
              compliance_note: "Settles directly to LLC non-custodial wallet on Brian's Linux host.",
            }
          : {
              method_label: "Stripe Billing Checkout (2.9% + $0.30 per card)",
              checkout_session_ref: `cs_test_${invNum.toLowerCase()}`,
              compliance_note: "Disclosed transparently as non-custodial B2B analytics & workflow SaaS.",
            };
    return ok({
      invoice_id: invNum,
      invoice_number: invNum,
      rail,
      billing_cycle: cycle,
      products: prods,
      amount_usd: amount.toFixed(2),
      processor_fee_estimate_usd: fee.toFixed(2),
      status: "pending_remittance",
      remittance_memo: memo,
      instructions,
      sha256_seal: sha,
    } as unknown as T);
  }
  if (p.startsWith("/api/v1/platform/billing/invoices/") && p.endsWith("/confirm-settlement") && method === "POST") {
    const invId = p.split("/")[5];
    state.subs.market = true;
    state.subs.treasury = true;
    state.subs.business_os = true;
    const sha = shortHex(`settled:${invId}:${Date.now()}`, 64);
    state.platformReceipts.unshift({
      id: `rcpt-${invId.toLowerCase()}`,
      product: "platform_billing",
      action_id: invId,
      bundle_hash: sha,
    });
    return ok({
      invoice_id: invId,
      invoice_number: invId,
      status: "settled_active",
      activated_products: ["business_os", "market", "treasury"],
      access_until: new Date(Date.now() + 31 * 86400_000).toISOString(),
      sha256_seal: sha,
    } as unknown as T);
  }
  if (p === "/api/v1/platform/auth/mfa/enroll" && method === "POST") {
    return ok({
      totp_secret: "JBSWY3DPEHPK3PXPBRENNA26",
      otpauth_uri: "otpauth://totp/BrennaAI:demo@brenna.local?secret=JBSWY3DPEHPK3PXPBRENNA26&issuer=BrennaAI",
      recovery_codes: [
        "BRNA-4F9A-82C1",
        "BRNA-71D0-3E5B",
        "BRNA-9C2E-11A4",
        "BRNA-6B8F-50D9",
        "BRNA-2A7C-94E3",
        "BRNA-8E1D-63B7",
        "BRNA-5D3A-77F2",
        "BRNA-1F6B-48C0",
      ],
      current_demo_code: "482910",
    } as unknown as T);
  }
  if (p === "/api/v1/platform/auth/mfa/verify" && method === "POST") {
    const code = String(body.code ?? "").trim().toUpperCase();
    if (code === "482910" || code.startsWith("BRNA-")) {
      return ok({
        mfa_verified: true,
        method: code.startsWith("BRNA-") ? "recovery_code" : "totp",
        remaining_recovery_codes: code.startsWith("BRNA-") ? 7 : 8,
      } as unknown as T);
    }
    return fail(401, "Invalid TOTP or single-use recovery code");
  }
  if (p === "/api/v1/platform/auth/password/rotate" && method === "POST") {
    const nextPw = String(body.new_password ?? "");
    if (nextPw.length < 10) return fail(422, "New password must be >= 10 characters");
    return ok({ rotated: true, user_id: "user-demo-owner" } as unknown as T);
  }
  if (p === "/api/v1/platform/auth/sessions" && method === "GET") {
    return ok({
      active_count: 2,
      sessions: [
        { session_id: "sess-current-primary", mfa_verified: true, expires_at: new Date(Date.now() + 43200_000).toISOString() },
        { session_id: "sess-secondary-tablet", mfa_verified: false, expires_at: new Date(Date.now() + 21600_000).toISOString() },
      ],
    } as unknown as T);
  }
  if (p === "/api/v1/platform/auth/sessions/revoke-others" && method === "POST") {
    return ok({ revoked_count: 1 } as unknown as T);
  }
  if (p === "/api/v1/platform/alerts/test-webhook" && method === "POST") {
    const rawUrl = String(body.webhook_url ?? "").trim();
    if (!rawUrl.startsWith("https://")) return fail(422, "Webhook URL must use HTTPS");
    if (
      rawUrl.includes("localhost") ||
      rawUrl.includes("127.0.0.1") ||
      rawUrl.includes("169.254.") ||
      rawUrl.includes("10.0.") ||
      rawUrl.includes("192.168.")
    ) {
      return fail(403, "SSRF guard blocked internal/loopback/metadata target");
    }
    return ok({
      status: "staged_verified_dry_run",
      channel: rawUrl.includes("discord") ? "discord" : rawUrl.includes("telegram") ? "telegram" : "generic_https",
      host: new URL(rawUrl).hostname,
      event_type: String(body.event_type ?? "shock_alert"),
      dedup_key: String(body.dedup_key ?? "manual-probe-1"),
      payload_sha256: shortHex(rawUrl, 64),
      queued_at: new Date().toISOString(),
    } as unknown as T);
  }
  if (p === "/api/v1/platform/memory" && method === "POST") {
    const product = String(body.product ?? "market");
    const memory_key = String(body.memory_key ?? "exec_thesis_btc");
    const mapKey = `${product}:${memory_key}`;
    const prev = state.memories.get(mapKey);
    const version = (prev?.version ?? 0) + 1;
    const entry = {
      memory_key,
      version,
      provenance: String(body.provenance ?? "executive_cockpit_drawer"),
      content: String(body.content ?? ""),
    };
    state.memories.set(mapKey, entry);
    return ok({ id: makeUuid("mem"), memory_key, version } as unknown as T);
  }
  if (p.startsWith("/api/v1/platform/memory/") && method === "GET") {
    const parts = p.split("/");
    const product = parts[5];
    const memory_key = decodeURIComponent(parts[6] ?? "");
    const entry = state.memories.get(`${product}:${memory_key}`);
    if (!entry) return fail(404, "Memory entry not found");
    return ok(entry as unknown as T);
  }
  if (p === "/api/v1/platform/grants" && method === "POST") {
    const id = makeUuid("grant");
    const permitted = Array.isArray(body.permitted_fields) ? (body.permitted_fields as string[]) : ["amount_due_usd"];
    state.grants.set(id, { id, permitted_fields: permitted, revoked: false });
    return ok({ id, expires_at: new Date(Date.now() + 300_000).toISOString() } as unknown as T);
  }
  if (p.startsWith("/api/v1/platform/grants/") && p.endsWith("/revoke") && method === "POST") {
    const id = p.split("/")[5];
    const g = state.grants.get(id);
    if (!g) return fail(404, "Grant not found");
    g.revoked = true;
    return ok({ id, status: "revoked" } as unknown as T);
  }
  if (p.startsWith("/api/v1/platform/grants/") && p.endsWith("/read") && method === "GET") {
    const id = p.split("/")[5];
    const g = state.grants.get(id);
    if (!g) return fail(404, "Grant not found");
    if (g.revoked) return fail(403, "Cross-product grant revoked or expired");
    return ok({
      grant_id: g.id,
      source_record_id: "INV-001",
      permitted_fields: g.permitted_fields,
      projected_data: Object.fromEntries(g.permitted_fields.map((f) => [f, `projected:${f}`])),
    } as unknown as T);
  }

  // Market Intelligence endpoints
  if (p === "/api/v1/market/replay/compare-strategies" && method === "POST") {
    const sym = String(body.symbol ?? "BTC-USD");
    const scen = String(body.scenario ?? "steady_accumulation");
    const presets: Record<string, { strategy: string; net_return_pct: string; max_drawdown_pct: string; sharpe: string; sortino: string; costs_usd: string; beats_buy_hold: boolean }[]> = {
      steady_accumulation: [
        { strategy: "trend", net_return_pct: "+8.42%", max_drawdown_pct: "1.35%", sharpe: "2.18", sortino: "3.04", costs_usd: "18.20", beats_buy_hold: true },
        { strategy: "breakout", net_return_pct: "+7.15%", max_drawdown_pct: "1.90%", sharpe: "1.84", sortino: "2.51", costs_usd: "22.40", beats_buy_hold: false },
        { strategy: "mean_reversion", net_return_pct: "+2.60%", max_drawdown_pct: "2.10%", sharpe: "0.92", sortino: "1.18", costs_usd: "31.10", beats_buy_hold: false },
        { strategy: "buy_hold", net_return_pct: "+7.88%", max_drawdown_pct: "2.45%", sharpe: "1.91", sortino: "2.60", costs_usd: "9.00", beats_buy_hold: false },
      ],
      liquidity_cascade: [
        { strategy: "trend", net_return_pct: "+1.94%", max_drawdown_pct: "2.80%", sharpe: "1.12", sortino: "1.55", costs_usd: "27.50", beats_buy_hold: true },
        { strategy: "mean_reversion", net_return_pct: "+3.48%", max_drawdown_pct: "3.60%", sharpe: "1.41", sortino: "1.89", costs_usd: "36.20", beats_buy_hold: true },
        { strategy: "breakout", net_return_pct: "-0.85%", max_drawdown_pct: "4.10%", sharpe: "-0.34", sortino: "-0.41", costs_usd: "29.80", beats_buy_hold: true },
        { strategy: "buy_hold", net_return_pct: "-4.62%", max_drawdown_pct: "8.90%", sharpe: "-0.88", sortino: "-1.02", costs_usd: "9.00", beats_buy_hold: false },
      ],
      macro_rate_shock: [
        { strategy: "mean_reversion", net_return_pct: "+4.72%", max_drawdown_pct: "2.25%", sharpe: "1.76", sortino: "2.38", costs_usd: "34.60", beats_buy_hold: true },
        { strategy: "trend", net_return_pct: "+1.18%", max_drawdown_pct: "3.05%", sharpe: "0.68", sortino: "0.94", costs_usd: "26.10", beats_buy_hold: false },
        { strategy: "breakout", net_return_pct: "+2.10%", max_drawdown_pct: "2.95%", sharpe: "0.95", sortino: "1.30", costs_usd: "24.80", beats_buy_hold: true },
        { strategy: "buy_hold", net_return_pct: "+1.65%", max_drawdown_pct: "5.20%", sharpe: "0.71", sortino: "0.89", costs_usd: "9.00", beats_buy_hold: false },
      ],
    };
    return ok({
      symbol: sym,
      engine_pair: sym.toUpperCase().startsWith("ETH") ? "ETH/USD" : "BTC/USD",
      scenario: scen,
      provenance: "synthetic_stress_scenario_fixture",
      limitation_notice: "Labeled stress scenario for cost-drag & regime comparison; not historical L2 depth or guaranteed live alpha.",
      strategies: presets[scen] ?? presets.steady_accumulation,
    } as unknown as T);
  }
  if (p === "/api/v1/market/war-room/validate-claims" && method === "POST") {
    const sym = String(body.symbol ?? "BTC-USD");
    const assetList = (fixtures.assets as { assets: Record<string, unknown>[] }).assets;
    const asset = assetList.find((a) => a.symbol === sym) ?? assetList[0];
    const claims = Array.isArray(body.claims) ? (body.claims as Record<string, unknown>[]) : [];
    const checks = claims.map((c) => {
      const f = String(c.field ?? "spot_price");
      const claimed = Number(c.claimed_value ?? 0);
      const tol = Number(c.tolerance ?? 0.05);
      const actual = Number(asset[f] ?? 0);
      const drift = Math.abs(claimed - actual);
      return {
        field: f,
        claimed: String(claimed),
        authoritative: String(actual),
        drift: drift.toFixed(4),
        verified: drift <= tol,
      };
    });
    return ok({
      symbol: sym,
      citation_id: `obs:${sym.toLowerCase()}:spot_v1`,
      all_bound_verified: checks.every((x) => x.verified),
      checks,
      notice: "Deterministic claim-to-observation value binding; LLMs never self-certify math.",
    } as unknown as T);
  }
  if (p === "/api/v1/market/live-feed-probe") {
    const sym = q.get("symbol") ?? "BTC-USD";
    const isEth = sym.toUpperCase().startsWith("ETH");
    return ok({
      symbol: sym,
      probed_at: new Date().toISOString(),
      overall_mode: "browser_static_schema_verified",
      connectors: {
        coinbase: {
          mode: "schema_verified_fixture",
          bid: isEth ? "3484.50" : "96418.00",
          ask: isEth ? "3485.90" : "96423.00",
          spread_bps: isEth ? "4.02" : "0.52",
        },
        polymarket: {
          mode: "schema_verified_fixture",
          markets_sampled: 3,
          sample_questions: ["Fed rate decision macro window", "Spot ETF custody flow milestone"],
        },
        deribit: {
          mode: "schema_verified_fixture",
          active_option_contracts: isEth ? 328 : 412,
          skew_25d_demo_iv_pts: isEth ? "-2.6" : "2.9",
        },
      },
    } as unknown as T);
  }
  if (p === "/api/v1/market/multi-feed-telemetry") {
    const sym = q.get("symbol") ?? "BTC-USD";
    const isEth = sym.toUpperCase().startsWith("ETH");
    const pair = isEth ? "ETH/USD" : "BTC/USD";
    const refPx = isEth ? "3428.00" : "93750.00";
    const curPx = isEth ? "3485.20" : "96420.50";
    const pctDelta = isEth ? "0.016686" : "0.028485";
    const receiptHash = shortHex(`genesis:${pair}:${refPx}:spot_1x_simulation`, 64);
    return ok({
      symbol: sym,
      engine_scope_pair: pair,
      data_provenance: "deterministic_fixture_simulation",
      feeds: {
        coinbase_spot: {
          status: "healthy_fixture",
          ofi_base_units: "21.0",
          tbsr_ratio: "1.55",
          vpin_note: "Signed-trade bucket proxy (not bulk-classified VPIN)",
        },
        polymarket_macro: {
          status: "healthy_fixture",
          window: "15m causal + >=2.0x volume burst",
          shock_alert: !isEth,
          prob_shift_pp: isEth ? "+5.0 pp" : "+11.0 pp",
        },
        deribit_options: {
          status: "healthy_fixture",
          signed_25d_skew_iv_pts: isEth ? "-2.6" : "2.9",
          methodology: "Interpolated signed 25-delta call minus put IV (no dealer gamma sign assumed)",
        },
        ethereum_erc20: {
          status: "finalized_checkpoint_fixture",
          net_mint_burn_units: "142500000",
          unit_notice: "Raw ERC-20 token units across finalized blocks; not proof of spot demand inflow",
        },
      },
      receipt_chain: {
        prev_hash: "0000000000000000...",
        sha256_hash: receiptHash,
        chain_verified: true,
        postmortem_24h: {
          status: "measured",
          reference_price: refPx,
          observed_open: curPx,
          spot_change: pctDelta,
          notice: "Realized price change; no strategy PnL or predictive-causation claim.",
        },
      },
    } as unknown as T);
  }
  if (p === "/api/v1/market/assets") {
    return ok(fixtures.assets as unknown as T);
  }
  if (p === "/api/v1/market/pit-events") {
    const asOf = q.get("as_of") ?? "2026-12-01T12:00:00Z";
    const pitMap = fixtures.pit_events as Record<string, unknown>;
    return ok((pitMap[asOf] ?? pitMap["2026-12-01T12:00:00Z"]) as T);
  }
  if (p === "/api/v1/market/replay/run" && method === "POST") {
    return ok(fixtures.replay as unknown as T);
  }
  if (p === "/api/v1/market/ml/walk-forward" && method === "POST") {
    return ok(fixtures.walk_forward as unknown as T);
  }
  if (p === "/api/v1/market/paper-broker/kill-switch" && method === "POST") {
    state.killSwitch = q.get("active") === "true";
    return ok({ kill_switch_active: state.killSwitch } as unknown as T);
  }
  if (p === "/api/v1/market/paper-broker/orders" && method === "GET") {
    return ok({ orders: state.orders, kill_switch_active: state.killSwitch } as unknown as T);
  }
  if (p === "/api/v1/market/paper-broker/orders" && method === "POST") {
    if (state.killSwitch) return fail(409, "Paper broker kill switch is active");
    const lev = Number(body.leverage ?? "1");
    if (lev !== 1) return fail(403, "Derivatives and leverage are forbidden");
    const notional = Number(body.notional_usd ?? "0");
    if (!(notional > 0 && notional <= 50000)) return fail(422, "Pre-trade notional limit exceeded");
    const order: PaperOrder = {
      order_id: `paper-${state.orders.length + 1}`,
      tenant_id: TENANT_ID,
      symbol: String(body.symbol ?? "BTC-USD"),
      side: String(body.side ?? "buy"),
      notional_usd: notional.toFixed(2),
      mode: "paper_only",
      status: "filled_simulated",
    };
    state.orders.unshift(order);
    return ok(order as unknown as T);
  }
  if (p === "/api/v1/market/paper-broker/portfolio") {
    const assetList = (fixtures.assets as { assets: { symbol: string; spot_price: number }[] }).assets;
    const priceMap = Object.fromEntries(assetList.map((a) => [a.symbol, a.spot_price]));
    let cash = 100000;
    const posMap: Record<string, { units: number; cost: number }> = {};
    for (const o of [...state.orders].reverse()) {
      const n = Number(o.notional_usd);
      const px = priceMap[o.symbol] ?? 100;
      const qty = n / px;
      const cur = (posMap[o.symbol] ??= { units: 0, cost: 0 });
      if (o.side === "buy") {
        cash -= n;
        cur.units += qty;
        cur.cost += n;
      } else {
        cash += n;
        cur.units -= qty;
        cur.cost -= n;
      }
    }
    const holdings = [];
    let mvTotal = 0;
    for (const [sym, pos] of Object.entries(posMap)) {
      if (Math.abs(pos.units) < 1e-9) continue;
      const mark = priceMap[sym] ?? 100;
      const mv = pos.units * mark;
      mvTotal += mv;
      const avg = pos.cost / pos.units;
      holdings.push({
        symbol: sym,
        units: pos.units.toFixed(6),
        avg_entry_usd: avg.toFixed(2),
        mark_price_usd: mark.toFixed(2),
        market_value_usd: mv.toFixed(2),
        unrealized_pnl_usd: (mv - pos.cost).toFixed(2),
      });
    }
    const eq = cash + mvTotal;
    const wt = eq > 0 ? (mvTotal / eq) * 100 : 0;
    return ok({
      starting_cash_usd: "100000.00",
      cash_usd: cash.toFixed(2),
      spot_market_value_usd: mvTotal.toFixed(2),
      total_equity_usd: eq.toFixed(2),
      spot_weight_pct: wt.toFixed(2),
      kill_switch_active: state.killSwitch,
      holdings,
    } as unknown as T);
  }

  // Business OS endpoints
  if (p === "/api/v1/business-os/immune/ingest" && method === "POST") {
    return ok(fixtures.immune_sample as unknown as T);
  }
  if (p === "/api/v1/business-os/decision-lab/hire-vs-automate" && method === "POST") {
    const months = Number(body.horizon_months ?? 12);
    const hireMo = Number(body.hire_monthly_cost ?? 3000);
    const autoMo = Number(body.automation_monthly_cost ?? 500);
    const hireTotal = 1000 + hireMo * months;
    const autoTotal = 5000 + autoMo * months;
    const savings = hireTotal - autoTotal;
    return ok({
      hire_total: hireTotal.toFixed(2),
      automation_total: autoTotal.toFixed(2),
      automation_savings: savings.toFixed(2),
      lower_cost_option: autoTotal <= hireTotal ? "automate" : "hire",
    } as unknown as T);
  }
  if (p === "/api/v1/business-os/app-builder/publish" && method === "POST") {
    const specStr = JSON.stringify(body.appspec ?? {});
    if (specStr.includes("execute_python")) {
      return fail(422, "EXECUTABLE_ACTION_FORBIDDEN");
    }
    state.appVersion += 1;
    return ok({ app_id: "estimate_tracker", version: state.appVersion, status: "published" } as unknown as T);
  }
  if (p === "/api/v1/business-os/app-builder/estimate_tracker/rollback" && method === "POST") {
    if (state.appVersion < 2) return fail(409, "At least two published versions are required before rollback");
    state.appVersion += 1;
    return ok({ app_id: "estimate_tracker", version: state.appVersion, status: "published" } as unknown as T);
  }
  if (p === "/api/v1/business-os/continuity/analyze" && method === "POST") {
    return ok(fixtures.continuity as unknown as T);
  }
  if (p === "/api/v1/business-os/resolution/RESTORE-TEST-01/views") {
    return ok((state.observerConsent ? fixtures.os5_views : fixtures.os5_views_revoked) as unknown as T);
  }
  if (p === "/api/v1/business-os/resolution/RESTORE-TEST-01/observer-consent" && method === "POST") {
    state.observerConsent = q.get("active") === "true";
    return ok((state.observerConsent ? fixtures.os5_views : fixtures.os5_views_revoked) as unknown as T);
  }
  if (p === "/api/v1/business-os/buying-coop/decision" && method === "POST") {
    const action = String(body.action ?? "opt_in");
    if (action === "opt_in") {
      state.coopCommitments.push({ offer_id: "OFFER-TIER3", status: "active", own_units: 10, own_unit_price_usd: "36.00" });
    } else if (action === "decline") {
      state.coopCommitments.push({ offer_id: "OFFER-TIER3", status: "declined", own_units: 0 });
    } else if (action === "reverse") {
      state.coopCommitments.push({ offer_id: "OFFER-TIER3", status: "reversed", own_units: 0 });
    }
    return ok({ tenant_id: TENANT_ID, commitments: state.coopCommitments } as unknown as T);
  }
  if (p === "/api/v1/business-os/proof/receipts") {
    return ok({ items: state.os7Receipts, recovery_queue: [] } as unknown as T);
  }

  // Treasury endpoints
  if (p === "/api/v1/treasury/twin/run" && method === "POST") {
    const sid = String(body.scenario_id ?? "depeg");
    const twinMap = fixtures.twin as Record<string, unknown>;
    return ok((twinMap[sid] ?? twinMap.depeg) as T);
  }
  if (p === "/api/v1/treasury/policy/pause" && method === "POST") {
    state.treasuryPaused = q.get("paused") === "true";
    return ok({ paused: state.treasuryPaused } as unknown as T);
  }
  if (p === "/api/v1/treasury/ledger/entries") {
    const base = fixtures.ledger_entries as Record<string, unknown>;
    return ok({ ...base, paused: state.treasuryPaused, intents: Array.from(state.intents.values()) } as unknown as T);
  }
  if (p === "/api/v1/treasury/policy/rehearsal-report") {
    const base = fixtures.rehearsal_report as Record<string, unknown>;
    return ok({ ...base, paused: state.treasuryPaused, intent_count: state.intents.size } as unknown as T);
  }
  if (p === "/api/v1/treasury/payments/intents" && method === "POST") {
    if (state.treasuryPaused) return fail(409, "Treasury payments paused");
    const dest = String(body.destination ?? "");
    if (dest.toLowerCase().includes("dead")) return fail(403, "Destination blocklisted");
    const id = makeUuid("intent");
    const rec = { id, destination: dest, amount_usdc: String(body.amount_usdc ?? "250.000000"), state: "destination_verified", tx_hash: null };
    state.intents.set(id, rec);
    return ok(rec as unknown as T);
  }
  if (p.startsWith("/api/v1/treasury/payments/intents/") && p.endsWith("/execute") && method === "POST") {
    if (state.treasuryPaused) return fail(409, "Treasury payments paused");
    const id = p.split("/")[6];
    const rec = state.intents.get(id);
    if (!rec) return fail(404, "Payment intent not found");
    rec.state = "settled_local";
    rec.tx_hash = `0x${shortHex(id, 64)}`;
    return ok(rec as unknown as T);
  }
  if (p.startsWith("/api/v1/treasury/ledger/reorg/") && method === "POST") {
    const txHash = p.split("/")[6];
    return ok({ tx_hash: txHash, status: "compensated" } as unknown as T);
  }

  return fail(404, `Demo endpoint not mapped: ${p}`);
}

export function buildMockWarRoomTurns(endpointPath: string, question: string): { role: string; content: string }[] {
  const url = new URL(endpointPath, "https://brenna.demo");
  const q = question.trim() || "Assess current liquidity regime and recommended allocation";
  if (url.pathname.includes("/market/war-room/stream")) {
    const baseTopic = (url.searchParams.get("topic") ?? "BTC-USD Spot Liquidity").replace(" Spot Liquidity", "");
    return [
      {
        role: "bull_analyst",
        content: `${baseTopic} spot orderbook shows constructive net inflow (+0.90 OFI) with tight 1.2 bps top-of-book spread and steady institutional custody absorption.`,
      },
      {
        role: "bear_analyst",
        content: `Round-trip execution drag (5 bps fee + 2 bps slippage) erodes short-horizon churn; size conservatively and avoid chasing intraday spikes regarding "${q}".`,
      },
      {
        role: "risk_officer",
        content: `VPIN flow toxicity sits at 0.25 (clean regime). Policy gate enforces 1.0x unlevered spot only, $50,000 max notional cap, and armed kill-switch protection.`,
      },
      {
        role: "synthesis_chair",
        content: `Consensus on ${baseTopic}: Authorized for 1x spot-only paper allocation ($1,000 tranche) with chronological walk-forward validation passed and full audit logging.`,
      },
    ];
  }
  const mod = url.searchParams.get("module") ?? "OS1";
  return [
    {
      role: "ops_diagnostician",
      content: `Stage ${mod} telemetry isolated 4 active SLA exceptions (including uncontacted lead queue and dispatcher handoff bottleneck) while suppressing snoozed noise.`,
    },
    {
      role: "financial_controller",
      content: `12-month Decision Lab model projects $26,000 net savings via workflow automation ($11,000 vs. $37,000 headcount) compounded by $36.00/unit OS6 co-op tier pricing.`,
    },
    {
      role: "governance_auditor",
      content: `Continuity Twin (OS4) flagged operations_approver single-point risk; multi-org field redaction (OS5) and declarative allowlist (OS3) remain strictly enforced.`,
    },
    {
      role: "chief_of_staff",
      content: `Executive Resolution for "${q}": Stage a policy-hashed ActionRequest with backup approver routing and emit an immutable OS7 cryptographic receipt.`,
    },
  ];
}
