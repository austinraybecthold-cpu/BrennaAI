"use client";

import { useState } from "react";

type TreasuryView = "Overview" | "Payments" | "Policy & Approvals" | "Exposure & Scenarios" | "Evidence";

const VIEWS: TreasuryView[] = ["Overview", "Payments", "Policy & Approvals", "Exposure & Scenarios", "Evidence"];

export function TreasuryWorkspace() {
  const [view, setView] = useState<TreasuryView>("Overview");
  const [scenario, setScenario] = useState<"depeg" | "settlement_delay" | "rpc_outage">("depeg");

  const scenarioSummary: Record<typeof scenario, string> = {
    depeg: "1,300 bps shock ($0.87) → policy holds settlement until recovery to $1.00.",
    settlement_delay: "4h stressed confirmation → pending_confirmation at 15m, 0 duplicate settlements.",
    rpc_outage: "Primary fails twice → automatic failover at 12s, settled at 42s with 0 duplicates.",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="text-type-xs uppercase tracking-wider text-accent-champagne">
            Local Anvil + Safe Simulation · TEST_USDC_6DEC · No Mainnet Funds
          </p>
          <p className="mt-1 text-type-sm text-muted">
            Obligation modeling, independent destination verification, cooling-off, and reorg reconciliation.
          </p>
        </div>
        <span className="rounded border border-hairline border-acknowledged-unverified-border bg-acknowledged-unverified-surface px-2.5 py-1 font-mono text-type-xs text-acknowledged-unverified">
          Chain ID 31337 · Local Only
        </span>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Treasury views">
        {VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`rounded border border-hairline px-3 py-1.5 text-type-xs transition ${
              view === v
                ? "border-accent-emerald bg-raised text-ink"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <div className="rounded border border-hairline border-line bg-raised p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{view}</h2>
          <span className="font-mono text-type-xs text-muted">Asset: TEST_USDC_6DEC (6 decimals)</span>
        </div>

        {view === "Exposure & Scenarios" ? (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["depeg", "settlement_delay", "rpc_outage"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScenario(s)}
                  className={`rounded border border-hairline px-3 py-1 font-mono text-type-xs ${
                    scenario === s ? "border-accent-emerald bg-surface text-ink" : "border-line text-muted"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="rounded border border-hairline border-line bg-surface p-3 text-type-sm text-ink">
              {scenarioSummary[scenario]}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-type-sm text-muted">
            {view === "Payments" && "Payment intents enforce independent destination verification, cooling-off window, and pinned-block simulation before signing."}
            {view === "Policy & Approvals" && "Dual-control approval binds payload hash, policy version, and expiry. Blocklisted destinations fail closed."}
            {view === "Evidence" && "Reconciliation checks opening balance + canonical ledger movements = ending balance, with compensating entries on reorg."}
            {view === "Overview" && "Wallet balances are separated across operating, reserve, and milestone escrow liabilities."}
          </p>
        )}
      </div>
    </div>
  );
}
