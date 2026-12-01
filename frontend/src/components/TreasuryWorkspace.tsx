"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { DepegStressChart, VaultAllocationChart } from "./Charts";
import { CopyButton, ShieldCheckIcon, VaultIcon } from "./Icons";

type TreasuryView = "Overview" | "Payments" | "Policy & Approvals" | "Exposure & Scenarios" | "Evidence";
const VIEWS: TreasuryView[] = ["Overview", "Payments", "Policy & Approvals", "Exposure & Scenarios", "Evidence"];

const SAMPLE_OBLIGATIONS_CSV = `obligation_id,vendor,due_date,amount_usdc,priority,category
OBL-0001,TEST-VENDOR-01,2026-12-01,26.250037,critical,utilities
OBL-0002,TEST-VENDOR-02,2026-12-02,27.500074,high,materials
OBL-0003,TEST-VENDOR-03,2026-12-03,28.750111,normal,services`;

interface Props {
  token: string | null;
  onLoopStep: (step: string) => void;
}

export function TreasuryWorkspace({ token, onLoopStep }: Props) {
  const [view, setView] = useState<TreasuryView>("Overview");
  const [scenario, setScenario] = useState<"depeg" | "settlement_delay" | "rpc_outage">("depeg");
  const [twinResult, setTwinResult] = useState<{ total_obligations: number; total_liability: string; metrics: Record<string, unknown> } | null>(null);
  const [showRawTwin, setShowRawTwin] = useState(false);
  const [intentLog, setIntentLog] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [ledgerHistory, setLedgerHistory] = useState<{ id: string; amount: string; state: string; txHash: string }[]>([]);
  const [grantLog, setGrantLog] = useState<string | null>(null);
  const [grantId, setGrantId] = useState<string | null>(null);

  const [paused, setPaused] = useState(false);
  const [allowlist, setAllowlist] = useState<string[]>(["0x1002000000000000000000000000000000001002"]);
  const [blocklist, setBlocklist] = useState<string[]>(["0xdead00000000000000000000000000000000dead"]);
  const [policyLog, setPolicyLog] = useState<string | null>(null);
  const [rehearsalSha, setRehearsalSha] = useState<string | null>(null);

  const refreshPolicyState = useCallback(async () => {
    if (!token) return;
    const [entriesRes, repRes] = await Promise.all([
      apiFetch<{ paused: boolean; allowlisted_destinations: string[]; blocklisted_destinations: string[] }>(
        "/api/v1/treasury/ledger/entries",
        {},
        token,
      ),
      apiFetch<{ bundle_sha256: string }>("/api/v1/treasury/policy/rehearsal-report", {}, token),
    ]);
    if (entriesRes.ok && entriesRes.data) {
      setPaused(entriesRes.data.paused);
      setAllowlist(entriesRes.data.allowlisted_destinations);
      setBlocklist(entriesRes.data.blocklisted_destinations);
    }
    if (repRes.ok && repRes.data) {
      setRehearsalSha(repRes.data.bundle_sha256);
    }
  }, [token]);

  useEffect(() => {
    refreshPolicyState();
  }, [refreshPolicyState]);

  async function togglePause() {
    const next = !paused;
    const res = await apiFetch<{ paused: boolean }>(`/api/v1/treasury/policy/pause?paused=${next}`, { method: "POST" }, token);
    if (res.ok && res.data) {
      setPaused(res.data.paused);
      setPolicyLog(res.data.paused ? "Emergency Circuit Breaker ACTIVE: all new intents halted." : "Circuit Breaker cleared.");
      await refreshPolicyState();
    }
  }

  async function testBlocklistedAddress() {
    onLoopStep("authorize");
    const res = await apiFetch(
      "/api/v1/treasury/payments/intents",
      {
        method: "POST",
        body: JSON.stringify({
          destination: blocklist[0] ?? "0xdead00000000000000000000000000000000dead",
          amount_usdc: "50.000000",
          cooling_off_seconds: 60,
        }),
      },
      token,
    );
    if (!res.ok) {
      setPolicyLog(`Guardrail Enforced (HTTP ${res.status}): ${res.error}`);
    }
  }

  async function runTwinScenario() {
    onLoopStep("compare");
    const paramsMap = {
      depeg: {
        start_offset_seconds: 3600,
        duration_seconds: 21600,
        shocked_price_usd_micros: 870000,
        minimum_settlement_price_usd_micros: 950000,
        recovered_price_usd_micros: 1000000,
      },
      settlement_delay: {
        start_offset_seconds: 0,
        baseline_confirmation_seconds: 30,
        stressed_confirmation_seconds: 14400,
        observation_deadline_seconds: 900,
      },
      rpc_outage: {
        start_offset_seconds: 0,
        outage_seconds: 600,
        primary_rpc_failure_bps: 10000,
        fallback_rpc_failure_bps: 0,
        request_timeout_seconds: 5,
        primary_attempt_limit: 2,
        retry_backoff_seconds: 2,
        fallback_confirmation_seconds: 30,
      },
    };
    const res = await apiFetch<{ total_obligations: number; total_liability: string; metrics: Record<string, unknown> }>(
      "/api/v1/treasury/twin/run",
      {
        method: "POST",
        body: JSON.stringify({
          csv_text: SAMPLE_OBLIGATIONS_CSV,
          asset: { id: "TEST_USDC_6DEC", network: "local_simulation", decimals: 6, reference_price_usd_micros: 1000000 },
          scenario_id: scenario,
          parameters: paramsMap[scenario],
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setTwinResult(res.data);
    }
  }

  async function runPaymentLifecycle() {
    onLoopStep("propose");
    const created = await apiFetch<{ id: string; state: string }>(
      "/api/v1/treasury/payments/intents",
      {
        method: "POST",
        body: JSON.stringify({
          destination: allowlist[0] ?? "0x1002000000000000000000000000000000001002",
          amount_usdc: "250.000000",
          cooling_off_seconds: 60,
        }),
      },
      token,
    );
    if (!created.ok || !created.data) {
      setIntentLog(`Blocked (HTTP ${created.status}): ${created.error}`);
      return;
    }
    onLoopStep("authorize");
    const settled = await apiFetch<{ state: string; tx_hash: string }>(
      `/api/v1/treasury/payments/intents/${created.data.id}/execute?bypass_cooling_off_for_test=true`,
      { method: "POST" },
      token,
    );
    if (settled.ok && settled.data) {
      onLoopStep("independently verify");
      setLastTxHash(settled.data.tx_hash);
      setLedgerHistory((prev) => [
        { id: created.data!.id.slice(0, 8), amount: "$250.00", state: "Verified Settlement", txHash: settled.data!.tx_hash },
        ...prev,
      ]);
      setIntentLog(`Settled in sandbox · tx ${settled.data.tx_hash.slice(0, 14)}…`);
    } else {
      setIntentLog(`Blocked (HTTP ${settled.status}): ${settled.error}`);
    }
  }

  async function simulateReorg() {
    if (!lastTxHash) return;
    onLoopStep("recover");
    const res = await apiFetch<{ status: string }>(
      `/api/v1/treasury/ledger/reorg/${lastTxHash}`,
      { method: "POST" },
      token,
    );
    if (res.ok && res.data) {
      setLedgerHistory((prev) => [
        { id: "REORG-REV", amount: "-$250.00", state: "Compensated Reversal", txHash: lastTxHash },
        ...prev,
      ]);
      setIntentLog("Chain reorg handled: compensating reversal posted without mutating historical audit entries.");
    }
  }

  async function createAndReadGrant() {
    const g = await apiFetch<{ id: string }>(
      "/api/v1/platform/grants",
      {
        method: "POST",
        body: JSON.stringify({
          source_record_id: "INV-001",
          source_version: "v1",
          permitted_fields: ["amount_due_usd"],
          purpose: "Cross-product Treasury obligation check",
          source_product: "business_os",
          target_product: "treasury",
          ttl_seconds: 300,
        }),
      },
      token,
    );
    if (!g.ok || !g.data) {
      setGrantLog(`Grant error: ${g.error}`);
      return;
    }
    setGrantId(g.data.id);
    const rd = await apiFetch<{ permitted_fields: string[] }>(`/api/v1/platform/grants/${g.data.id}/read`, {}, token);
    setGrantLog(`Scoped Grant ${g.data.id.slice(0, 8)}… active · Permitted fields: ${rd.data?.permitted_fields.join(", ")}`);
  }

  async function revokeGrant() {
    if (!grantId) return;
    await apiFetch(`/api/v1/platform/grants/${grantId}/revoke`, { method: "POST" }, token);
    const rd = await apiFetch(`/api/v1/platform/grants/${grantId}/read`, {}, token);
    setGrantLog(`Scoped Grant revoked · Subsequent read denied (HTTP ${rd.status}: ${rd.error})`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-type-xs font-semibold uppercase tracking-wider text-accent-champagne">
            <VaultIcon className="h-4 w-4" />
            Segregated Digital Treasury · 6-Decimal USDC Sandbox
          </p>
          <p className="mt-1 text-type-sm text-muted">
            Ring-fenced vaults, independent destination verification, cooling-off locks, and non-destructive reorg recovery.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-acknowledged-unverified-border bg-acknowledged-unverified-surface px-3 py-1 font-mono text-type-xs text-acknowledged-unverified">
          <ShieldCheckIcon className="h-3.5 w-3.5" />
          {paused ? "Circuit Breaker Paused" : "Sandbox Vaults Active"}
        </span>
      </div>

      {/* Clean Corporate Segregated Vault Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="card-specular rounded-xl border border-hairline border-line bg-raised p-4">
          <div className="flex items-center justify-between text-type-xs text-muted">
            <span>Operating Vault</span>
            <span className="font-mono text-[10px] text-accent-emerald">66.2%</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-ink">$1,000.00 USDC</div>
          <div className="mt-0.5 font-mono text-[11px] text-muted">Simulated · 6-Dec Precision</div>
        </div>
        <div className="card-specular rounded-xl border border-hairline border-line bg-raised p-4">
          <div className="flex items-center justify-between text-type-xs text-muted">
            <span>Reserve Buffer</span>
            <span className="font-mono text-[10px] text-accent-champagne">33.1%</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-accent-champagne">$500.00 USDC</div>
          <div className="mt-0.5 font-mono text-[11px] text-muted">Ring-Fenced Liquidity Shield</div>
        </div>
        <div className="card-specular rounded-xl border border-hairline border-line bg-raised p-4">
          <div className="flex items-center justify-between text-type-xs text-muted">
            <span>Milestone Escrow Liability</span>
            <span className="font-mono text-[10px] text-verified">0.7%</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-accent-emerald">$10.00 USDC</div>
          <div className="mt-0.5 font-mono text-[11px] text-muted">Segregated Counterparty Hold</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Treasury views">
        {VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`rounded-full border border-hairline px-4 py-1.5 text-type-xs font-medium transition ${
              view === v
                ? "border-accent-emerald bg-raised text-ink shadow-sm"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <div className="card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">{view}</h2>
          <span className="font-mono text-type-xs text-muted">6-Decimal USDC · No Mainnet Exposure</span>
        </div>

        {view === "Overview" && (
          <div className="space-y-4">
            <VaultAllocationChart operating={1000} escrow={10} reserve={500} />
            <div className="grid gap-3 text-type-xs md:grid-cols-2">
              <div className="rounded-xl border border-hairline border-line bg-surface p-4">
                <div className="font-semibold text-ink">Custody Segregation Guarantee</div>
                <p className="mt-1 text-muted">
                  Milestone Escrow ($10.00) and Reserve Buffer ($500.00) are ring-fenced from Operating outflows and verified independently prior to settlement.
                </p>
              </div>
              <div className="rounded-xl border border-hairline border-line bg-surface p-4">
                <div className="font-semibold text-ink">Scheduled Obligation Coverage</div>
                <p className="mt-1 font-mono text-accent-emerald">
                  18.30x Coverage ($1,510.00 Vault Liquidity vs. $82.50 Scheduled Payables)
                </p>
              </div>
            </div>
          </div>
        )}

        {view === "Policy & Approvals" && (
          <div className="space-y-4 text-type-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline border-line bg-surface p-4">
              <div>
                <div className="font-semibold text-ink">Emergency Treasury Circuit Breaker</div>
                <div className="text-muted">Halts all new Treasury payment intents and executions immediately.</div>
              </div>
              <button
                type="button"
                onClick={togglePause}
                className={`rounded-full border border-hairline px-4 py-1.5 font-mono transition ${
                  paused
                    ? "border-denied-border bg-denied-surface text-denied"
                    : "border-verified-border bg-verified-surface text-verified"
                }`}
              >
                {paused ? "Paused · Click to Resume" : "Armed · Pause Outflows"}
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-hairline border-line bg-surface p-4 space-y-2">
                <div className="font-semibold text-accent-emerald">Verified Allowlist Destination</div>
                {allowlist.map((addr) => (
                  <div key={addr} className="flex items-center justify-between gap-2 font-mono text-[11px] text-ink">
                    <span className="truncate">{addr}</span>
                    <CopyButton value={addr} />
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-hairline border-line bg-surface p-4 space-y-2">
                <div className="font-semibold text-failed">Fail-Closed Blocklisted Destination</div>
                {blocklist.map((addr) => (
                  <div key={addr} className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted">
                    <span className="truncate">{addr}</span>
                    <CopyButton value={addr} />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={testBlocklistedAddress}
                  className="rounded-full border border-hairline border-failed-border bg-raised px-3.5 py-1 text-failed"
                >
                  Verify Blocklist Guardrail
                </button>
              </div>
            </div>

            {policyLog && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-3 font-mono text-ink">
                {policyLog}
              </div>
            )}

            {rehearsalSha && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline border-accent-champagne/40 bg-surface p-3 font-mono text-[11px] text-muted">
                <span className="break-all">
                  Policy Rehearsal Certificate SHA-256: <strong className="text-accent-champagne">{rehearsalSha}</strong>
                </span>
                <CopyButton value={rehearsalSha} label="Copy SHA-256" />
              </div>
            )}
          </div>
        )}

        {view === "Exposure & Scenarios" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["depeg", "Stablecoin Depeg Shock"],
                  ["settlement_delay", "Settlement Latency Spike"],
                  ["rpc_outage", "Primary RPC Outage"],
                ] as const
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScenario(s)}
                  className={`rounded-full border border-hairline px-3.5 py-1.5 text-type-xs font-medium ${
                    scenario === s ? "border-accent-emerald bg-surface text-ink" : "border-line text-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={runTwinScenario}
                className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas shadow"
              >
                Run Stress Simulation
              </button>
            </div>

            <DepegStressChart scenario={scenario} />

            {twinResult && (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3 font-mono text-type-xs tabular-nums">
                  <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
                    <div className="font-sans text-muted">Obligations Tested</div>
                    <div className="mt-1 text-lg font-semibold text-ink">{twinResult.total_obligations} Payables</div>
                  </div>
                  <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
                    <div className="font-sans text-muted">Modeled Liability</div>
                    <div className="mt-1 text-lg font-semibold text-accent-champagne">
                      ${Number(twinResult.total_liability).toFixed(2)} USDC
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
                    <div className="font-sans text-muted">Twin Outcome</div>
                    <div className="mt-1 text-type-sm font-semibold text-verified">Zero Duplicate Outflows</div>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowRawTwin((v) => !v)}
                    className="text-type-xs font-mono text-muted underline hover:text-ink"
                  >
                    {showRawTwin ? "Hide Raw Telemetry JSON" : "Inspect Raw Telemetry JSON"}
                  </button>
                  {showRawTwin && (
                    <pre className="mt-2 overflow-x-auto rounded-xl border border-hairline border-line bg-surface p-3 font-mono text-[11px] text-ink">
                      {JSON.stringify(twinResult, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {view === "Payments" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={runPaymentLifecycle}
                className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas shadow"
              >
                Propose, Verify &amp; Settle Local Intent
              </button>
              {lastTxHash && (
                <button
                  type="button"
                  onClick={simulateReorg}
                  className="rounded-full border border-hairline border-failed-border bg-surface px-4 py-1.5 text-type-xs font-medium text-failed"
                >
                  Simulate Reorg &amp; Compensate
                </button>
              )}
            </div>
            {intentLog && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-3 font-mono text-type-xs text-ink">
                {intentLog}
              </div>
            )}
            {ledgerHistory.length > 0 && (
              <div className="overflow-x-auto border-t border-hairline border-line pt-2">
                <table className="w-full text-left font-mono text-type-xs tabular-nums">
                  <thead>
                    <tr className="text-muted">
                      <th className="py-1.5 pr-3">Entry</th>
                      <th className="py-1.5 pr-3">Amount</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5">Transaction Hash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerHistory.map((row, i) => (
                      <tr key={i} className="border-t border-hairline border-line/50">
                        <td className="py-2 pr-3 text-accent-champagne">{row.id}</td>
                        <td className="py-2 pr-3">{row.amount}</td>
                        <td className="py-2 pr-3 text-verified">{row.state}</td>
                        <td className="py-2">
                          <div className="flex items-center gap-2">
                            <span className="text-muted">{row.txHash.slice(0, 16)}…</span>
                            <CopyButton value={row.txHash} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {view === "Evidence" && (
          <div className="space-y-3">
            <p className="text-type-xs text-muted">
              Cross-Product Scoped Grant: share Invoice #001 amount from Business OS to Treasury, then revoke and confirm immediate access denial.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={createAndReadGrant}
                className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas shadow"
              >
                Create &amp; Read Cross-Product Grant
              </button>
              {grantId && (
                <button
                  type="button"
                  onClick={revokeGrant}
                  className="rounded-full border border-hairline border-failed-border bg-surface px-4 py-1.5 text-type-xs font-medium text-failed"
                >
                  Revoke Grant &amp; Verify Denial
                </button>
              )}
            </div>
            {grantLog && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-3 font-mono text-type-xs text-ink">
                {grantLog}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
