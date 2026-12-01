"use client";

import { useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";

export function MarketWorkspace() {
  const [killSwitch, setKillSwitch] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<"BTC-USD" | "ETH-USD">("BTC-USD");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="text-type-xs uppercase tracking-wider text-accent-champagne">
            Research &amp; Simulation Only · No Customer Live Orders
          </p>
          <p className="mt-1 text-type-sm text-muted">
            {publicSiteCopy.products.marketIntelligence.description}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setKillSwitch((k) => !k)}
          className={`rounded border border-hairline px-3 py-1.5 text-type-xs font-medium transition ${
            killSwitch
              ? "border-failed-border bg-failed-surface text-failed"
              : "border-verified-border bg-verified-surface text-verified"
          }`}
        >
          {killSwitch ? "Kill Switch: ARMED (Orders Halted)" : "Paper Broker: Armed (Paper Only)"}
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded border border-hairline border-line bg-raised p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-type-sm font-semibold">Spot Feed &amp; Microstructure</h2>
            <div className="flex gap-1">
              {(["BTC-USD", "ETH-USD"] as const).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setSelectedSymbol(sym)}
                  className={`rounded border border-hairline px-2 py-0.5 font-mono text-type-xs ${
                    selectedSymbol === sym ? "border-accent-emerald text-ink" : "border-line text-muted"
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2 text-type-xs text-muted">
            {selectedSymbol} point-in-time &amp; OFI/VPIN computed only where trade-level data exists.
          </p>
          <p className="mt-2 font-mono text-type-xs text-pending">Source freshness: local_fixture</p>
        </div>

        <div className="rounded border border-hairline border-line bg-raised p-4">
          <h2 className="text-type-sm font-semibold">War Room (4-Role Synthesis)</h2>
          <ul className="mt-2 space-y-1 text-type-xs text-muted">
            <li>1. Bull Analyst · Cited thesis</li>
            <li>2. Bear Analyst · Fee/slippage drag</li>
            <li>3. Risk Officer · Spot-only / no leverage</li>
            <li>4. Synthesis Chair · Paper-test decision</li>
          </ul>
        </div>

        <div className="rounded border border-hairline border-line bg-raised p-4">
          <h2 className="text-type-sm font-semibold">EDGAR &amp; Disclosure Gates</h2>
          <p className="mt-2 text-type-xs text-muted">
            Form 4 / 13F point-in-time enforced (`filed_at &lt;= as_of`). Congressional live collection gated (`pending_review`).
          </p>
        </div>
      </div>
    </div>
  );
}
