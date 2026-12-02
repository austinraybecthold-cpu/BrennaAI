"use client";

import { useState } from "react";
import { ShieldCheckIcon } from "./Icons";

export type LegalTab = "terms" | "disclosures" | "privacy" | "refunds" | "data";

interface Props {
  open: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}

const TABS: { key: LegalTab; label: string }[] = [
  { key: "terms", label: "Terms of Service" },
  { key: "disclosures", label: "Non-Advisory Risk Notice" },
  { key: "privacy", label: "Privacy & Tenant RLS" },
  { key: "refunds", label: "Billing & Refunds" },
  { key: "data", label: "Market Data Attribution" },
];

export function LegalDisclosuresModal({ open, initialTab = "disclosures", onClose }: Props) {
  const [tab, setTab] = useState<LegalTab>(initialTab);
  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="card-specular flex max-h-[86vh] w-full max-w-2xl flex-col rounded-2xl border border-hairline border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline border-line px-6 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-4 w-4 text-accent-emerald" />
            <span className="font-semibold text-ink">BrennaAI Legal, Compliance &amp; Regulatory Disclosures</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-hairline border-line px-3 py-1 text-type-xs text-muted hover:text-ink"
          >
            Close ✕
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-hairline border-line bg-raised/60 px-6 py-2.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-full border border-hairline px-3 py-1 text-type-xs font-medium transition ${
                tab === t.key
                  ? "border-accent-emerald bg-verified-surface text-verified"
                  : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto p-6 text-type-xs leading-relaxed text-ink space-y-3">
          {tab === "disclosures" && (
            <>
              <h3 className="text-sm font-semibold text-accent-champagne">
                Non-Advisory, Non-Custodial &amp; Paper-Simulation Risk Disclosure
              </h3>
              <p>
                <strong>1. Software Analytics Only — Not Investment, Legal, or Tax Advice:</strong> BrennaAI provides
                deterministic software analytics, operational workflow tooling, treasury stress simulations, and
                multi-agent research summaries. Nothing in BrennaAI constitutes personalized investment advice, a
                solicitation to buy or sell any security, commodity, or digital asset, or broker-dealer / investment-adviser services.
              </p>
              <p>
                <strong>2. Zero Custody &amp; 1.0x Spot Simulation Boundary:</strong> BrennaAI never takes custody of client
                funds, never accepts customer exchange trading API keys, and enforces a hard 1.0x unlevered spot-only
                simulation policy in Market Intelligence (shorting, margin, perpetuals, and derivatives execution are blocked).
              </p>
              <p>
                <strong>3. Hypothetical Replay &amp; Post-Mortem Limitations:</strong> Simulated paper fills, cost-aware backtests,
                and 24-hour realized price post-mortems do not represent actual live trading returns and are not a guarantee
                of future performance. Public showcase telemetry uses labeled deterministic fixtures unless connected to an
                authenticated live ingestion instance.
              </p>
            </>
          )}

          {tab === "terms" && (
            <>
              <h3 className="text-sm font-semibold text-accent-champagne">Enterprise SaaS Terms of Service Summary</h3>
              <p>
                <strong>1. Modular Product Scope:</strong> Customers license Business OS, Crypto Spot Intelligence, and/or
                Business Treasury independently. Access is governed by tenant-scoped RBAC, step-up TOTP MFA where enabled,
                and active subscription entitlements.
              </p>
              <p>
                <strong>2. Acceptable Use &amp; Safety Gates:</strong> Users may not attempt to bypass human approval state
                machines, SSRF webhook filters, AppSpec code-injection validators, or non-custodial simulation limits.
              </p>
              <p>
                <strong>3. AI Specialist Council Output:</strong> Multi-agent War Room outputs validate structural citations
                against stored records, but language models can still misstate context; human operators retain sole
                authority over all operational and financial decisions.
              </p>
            </>
          )}

          {tab === "privacy" && (
            <>
              <h3 className="text-sm font-semibold text-accent-champagne">Privacy, Tenant Isolation &amp; Retention Policy</h3>
              <p>
                <strong>1. Row-Level Tenant Isolation:</strong> Production data is partitioned per tenant using PostgreSQL
                <code> FORCE ROW LEVEL SECURITY</code> (`NOBYPASSRLS` runtime roles) and hashed session tokens (`Argon2id`
                credential hashing).
              </p>
              <p>
                <strong>2. Explicit Cross-Product Consent:</strong> Data never crosses between Business OS, Treasury, and
                Market Intelligence without an explicit, time-bounded, revocable `CrossProductGrant`. OS4 continuity
                observation requires explicit opt-in consent.
              </p>
              <p>
                <strong>3. Encrypted Off-Host Backups:</strong> Database backups are encrypted client-side via `age` prior to
                off-host object storage upload.
              </p>
            </>
          )}

          {tab === "refunds" && (
            <>
              <h3 className="text-sm font-semibold text-accent-champagne">Transparent Billing, Cancellation &amp; Refund Policy</h3>
              <p>
                <strong>1. Supported Compliant Payment Rails:</strong> Subscriptions may be settled via $0-fee Direct B2B
                ACH / Wire Invoicing, self-hosted non-custodial BTCPay Server (USDC / BTC), or Stripe Billing.
              </p>
              <p>
                <strong>2. Self-Serve Cancellation:</strong> Subscriptions may be canceled at any time prior to the next
                renewal cycle; access continues through the paid `access_until` period with no surprise lock-in fees.
              </p>
              <p>
                <strong>3. Billing Disputes &amp; Proration:</strong> Duplicate charges or verified billing errors are refunded
                in full upon review; annual B2B contracts follow the executed order form terms.
              </p>
            </>
          )}

          {tab === "data" && (
            <>
              <h3 className="text-sm font-semibold text-accent-champagne">Market Data Provenance &amp; Attribution</h3>
              <p>
                <strong>1. Venue Attribution:</strong> Live server deployments ingest public spot order-book snapshots from
                Coinbase Exchange, prediction-market probabilities from Polymarket Gamma, public option summaries from
                Deribit, and finalized ERC-20 logs from Ethereum mainnet RPC nodes.
              </p>
              <p>
                <strong>2. Estimator Transparency:</strong> Order-flow toxicity uses an equal-volume signed-trade VPIN proxy
                (not bulk-classified VPIN). ERC-20 mint/burn figures represent raw finalized token units and do not imply
                direct spot demand inflows.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
