"use client";

import { useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";

type OsModuleKey = "OS1" | "OS2" | "OS3" | "OS4" | "OS5" | "OS6" | "OS7";

export function BusinessOsWorkspace() {
  const [activeModule, setActiveModule] = useState<OsModuleKey>("OS1");
  const [hireMonthly, setHireMonthly] = useState("3000");
  const [autoMonthly, setAutoMonthly] = useState("500");
  const [horizonMonths, setHorizonMonths] = useState("12");

  const hireTotal = 1000 + Number(hireMonthly || 0) * Number(horizonMonths || 12);
  const autoTotal = 5000 + Number(autoMonthly || 0) * Number(horizonMonths || 12);
  const savings = hireTotal - autoTotal;

  const modEntries = Object.entries(publicSiteCopy.businessOs.modules) as [
    OsModuleKey,
    (typeof publicSiteCopy.businessOs.modules)[OsModuleKey],
  ][];
  const current = publicSiteCopy.businessOs.modules[activeModule];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="text-type-xs uppercase tracking-wider text-accent-champagne">
            {publicSiteCopy.businessOs.tagline}
          </p>
          <p className="mt-1 text-type-sm text-muted">
            {publicSiteCopy.businessOs.onboarding.description}
          </p>
        </div>
        <span className="rounded border border-hairline border-verified-border bg-verified-surface px-2.5 py-1 text-type-xs text-verified">
          No Wallet Required
        </span>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Business OS modules">
        {modEntries.map(([key, mod]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeModule === key}
            onClick={() => setActiveModule(key)}
            className={`rounded border border-hairline px-3 py-1.5 text-left text-type-xs transition ${
              activeModule === key
                ? "border-accent-emerald bg-raised text-ink"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            <span className="font-mono font-semibold">{key}</span> · {mod.name}
          </button>
        ))}
      </div>

      <div className="rounded border border-hairline border-line bg-raised p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            {activeModule}: {current.name}
          </h2>
          <span className="text-type-xs text-muted">{current.stage}</span>
        </div>
        <p className="mt-1 text-type-sm text-muted">{current.summary}</p>

        {activeModule === "OS2" ? (
          <div className="mt-4 grid gap-4 md:grid-cols-4">
            <label className="block text-type-xs text-muted">
              Horizon (months)
              <input
                type="number"
                min={1}
                max={120}
                value={horizonMonths}
                onChange={(e) => setHorizonMonths(e.target.value)}
                className="mt-1 w-full rounded border border-hairline border-control bg-surface px-2.5 py-1.5 text-type-sm text-ink"
              />
            </label>
            <label className="block text-type-xs text-muted">
              Hire monthly (USD)
              <input
                type="number"
                min={0}
                value={hireMonthly}
                onChange={(e) => setHireMonthly(e.target.value)}
                className="mt-1 w-full rounded border border-hairline border-control bg-surface px-2.5 py-1.5 text-type-sm text-ink"
              />
            </label>
            <label className="block text-type-xs text-muted">
              Automate monthly (USD)
              <input
                type="number"
                min={0}
                value={autoMonthly}
                onChange={(e) => setAutoMonthly(e.target.value)}
                className="mt-1 w-full rounded border border-hairline border-control bg-surface px-2.5 py-1.5 text-type-sm text-ink"
              />
            </label>
            <div className="rounded border border-hairline border-line bg-surface p-3">
              <div className="text-type-xs text-muted">Deterministic Output</div>
              <div className="mt-1 font-mono text-type-sm text-accent-emerald">
                {savings >= 0 ? `Automate saves $${savings.toLocaleString()}` : `Hire saves $${Math.abs(savings).toLocaleString()}`}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded border border-hairline border-line bg-surface p-3 text-type-xs text-muted">
            {publicSiteCopy.states.empty.title}: {publicSiteCopy.states.empty.description}
          </div>
        )}
      </div>
    </div>
  );
}
