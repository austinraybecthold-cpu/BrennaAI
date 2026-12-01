"use client";

import { useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";

type OsModuleKey = "OS1" | "OS2" | "OS3" | "OS4" | "OS5" | "OS6" | "OS7";

const SAMPLE_OS1_CSV = `record_type,record_id,tenant_id,source_id,source_synced_at,as_of,status,last_activity_at,due_at,assignee_role,amount_due_usd,reconciliation_status,snoozed_until
lead,LEAD-001,TENANT-TEST-01,CRM-TEST,2026-12-01T11:30:00Z,2026-12-01T12:00:00Z,open,2026-11-10T09:00:00Z,,,,,
task,TASK-001,TENANT-TEST-01,CRM-TEST,2026-12-01T11:30:00Z,2026-12-01T12:00:00Z,open,2026-11-30T15:00:00Z,2026-11-30T17:00:00Z,dispatcher,,,
work_order,WO-001,TENANT-TEST-01,CRM-TEST,2026-12-01T11:30:00Z,2026-12-01T12:00:00Z,ready,2026-12-01T10:00:00Z,2026-12-02T17:00:00Z,,,,
invoice,INV-001,TENANT-TEST-01,CRM-TEST,2026-12-01T11:30:00Z,2026-12-01T12:00:00Z,unpaid,2026-11-24T09:00:00Z,2026-11-28T17:00:00Z,billing,480.00,payment_missing,
lead,LEAD-002,TENANT-TEST-01,CRM-TEST,2026-12-01T11:30:00Z,2026-12-01T12:00:00Z,open,2026-11-08T09:00:00Z,,,,,2026-12-03T12:00:00Z
source,CRM-STALE-TEST,TENANT-TEST-01,CRM-STALE-TEST,2026-11-29T12:00:00Z,2026-12-01T12:00:00Z,active,,,,,,`;

interface ImmuneResult {
  issues: { record_id: string; rule: string; outcome: string }[];
  source_health: { record_id: string; rule: string; outcome: string }[];
}

interface Props {
  token: string | null;
  onLoopStep: (step: string) => void;
}

export function BusinessOsWorkspace({ token, onLoopStep }: Props) {
  const [activeModule, setActiveModule] = useState<OsModuleKey>("OS1");
  const [os1Result, setOs1Result] = useState<ImmuneResult | null>(null);
  const [os1Error, setOs1Error] = useState<string | null>(null);
  const [os1Receipt, setOs1Receipt] = useState<string | null>(null);

  const [hireMonthly, setHireMonthly] = useState("3000");
  const [autoMonthly, setAutoMonthly] = useState("500");
  const [horizonMonths, setHorizonMonths] = useState("12");
  const [os2Result, setOs2Result] = useState<{ hire_total: string; automation_total: string; automation_savings: string; lower_cost_option: string } | null>(null);

  const [os3Log, setOs3Log] = useState<string | null>(null);
  const [os4Spof, setOs4Spof] = useState<{ node_id: string; blocked_nodes: string[]; suggested_backup_roles: string[] } | null>(null);
  const [os7Receipts, setOs7Receipts] = useState<{ action_id: string; target: string; state: string; recovery_suggestion: string }[] | null>(null);

  const modEntries = Object.entries(publicSiteCopy.businessOs.modules) as [
    OsModuleKey,
    (typeof publicSiteCopy.businessOs.modules)[OsModuleKey],
  ][];
  const current = publicSiteCopy.businessOs.modules[activeModule];

  async function runOs1Scan() {
    onLoopStep("detect");
    setOs1Error(null);
    const res = await apiFetch<ImmuneResult>(
      "/api/v1/business-os/immune/ingest",
      { method: "POST", body: JSON.stringify({ csv_text: SAMPLE_OS1_CSV, as_of: "2026-12-01T12:00:00Z" }) },
      token,
    );
    if (res.ok && res.data) {
      setOs1Result(res.data);
      onLoopStep("investigate");
    } else {
      setOs1Error(res.error ?? "Failed to run scan");
    }
  }

  async function proposeAndApprove(recordId: string) {
    onLoopStep("propose");
    const prop = await apiFetch<{ id: string; payload_hash: string }>(
      "/api/v1/platform/actions",
      {
        method: "POST",
        body: JSON.stringify({
          product: "business_os",
          target: `issue:${recordId}`,
          payload: { action: "assign_followup" },
          purpose: `Resolve ${recordId} from Business Immune System`,
          side_effect_class: "internal_reversible",
          idempotency_key: `ui-${recordId}-${Date.now()}`,
        }),
      },
      token,
    );
    if (!prop.ok || !prop.data) {
      setOs1Error(prop.error);
      return;
    }
    onLoopStep("authorize");
    const appr = await apiFetch<{ approval_id: string; state: string }>(
      `/api/v1/platform/actions/${prop.data.id}/approve`,
      {
        method: "POST",
        body: JSON.stringify({
          payload_hash: prop.data.payload_hash,
          source_versions: { csv: "os1_property_services" },
          ttl_seconds: 300,
        }),
      },
      token,
    );
    if (appr.ok && appr.data) {
      onLoopStep("act");
      setOs1Receipt(`Action ${prop.data.id.slice(0, 8)}… approved & queued (${appr.data.state}) · Approval ${appr.data.approval_id.slice(0, 8)}…`);
    } else {
      setOs1Error(appr.error);
    }
  }

  async function runOs2() {
    onLoopStep("compare");
    const res = await apiFetch<{ hire_total: string; automation_total: string; automation_savings: string; lower_cost_option: string }>(
      "/api/v1/business-os/decision-lab/hire-vs-automate",
      {
        method: "POST",
        body: JSON.stringify({
          horizon_months: Number(horizonMonths || 12),
          hire_setup_cost: "1000.00",
          hire_monthly_cost: `${Number(hireMonthly || 0).toFixed(2)}`,
          automation_setup_cost: "5000.00",
          automation_monthly_cost: `${Number(autoMonthly || 0).toFixed(2)}`,
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setOs2Result(res.data);
    }
  }

  async function runOs3(malicious: boolean) {
    onLoopStep("propose");
    const appspec = malicious
      ? { app_id: "estimate_tracker", actions: [{ id: "bad", type: "execute_python", source: "2+2" }] }
      : {
          app_id: "estimate_tracker",
          pages: [{ id: "estimates", components: [{ type: "Table" }, { type: "Form" }] }],
          actions: [{ id: "publish", type: "publish_estimate", approval_required: true }],
        };
    const res = await apiFetch<{ app_id: string; version: number; status: string }>(
      "/api/v1/business-os/app-builder/publish",
      { method: "POST", body: JSON.stringify({ appspec }) },
      token,
    );
    if (res.ok && res.data) {
      setOs3Log(`Published ${res.data.app_id} v${res.data.version} (declarative allowlist verified).`);
      onLoopStep("independently verify");
    } else {
      setOs3Log(`Blocked (HTTP ${res.status}): ${res.error}`);
    }
  }

  async function runOs4() {
    onLoopStep("investigate");
    const res = await apiFetch<{ single_points_of_failure: { node_id: string; blocked_nodes: string[]; suggested_backup_roles: string[] }[] }>(
      "/api/v1/business-os/continuity/analyze",
      {
        method: "POST",
        body: JSON.stringify({
          graph: {
            process_id: "RESTORATION_DISPATCH",
            nodes: [
              { id: "intake", owner_role: "intake_coordinator", backup_owner_roles: ["intake_backup"], runbook_ref: "RB-TEST-01" },
              { id: "authorize", owner_role: "operations_approver", backup_owner_roles: [], runbook_ref: "RB-TEST-02" },
              { id: "dispatch", owner_role: "dispatcher", backup_owner_roles: ["dispatch_backup"], runbook_ref: "RB-TEST-03" },
              { id: "verify", owner_role: "quality_reviewer", backup_owner_roles: ["quality_backup"], runbook_ref: "RB-TEST-04" },
            ],
            edges: [
              { from_node: "intake", to_node: "authorize" },
              { from_node: "authorize", to_node: "dispatch" },
              { from_node: "dispatch", to_node: "verify" },
            ],
          },
          allowed_roles: ["intake_coordinator", "intake_backup", "operations_approver", "dispatcher", "dispatch_backup", "quality_reviewer", "quality_backup"],
          allowed_runbooks: ["RB-TEST-01", "RB-TEST-02", "RB-TEST-03", "RB-TEST-04"],
          allowed_node_ids: ["intake", "authorize", "dispatch", "verify"],
          allowed_process_ids: ["RESTORATION_DISPATCH"],
        }),
      },
      token,
    );
    if (res.ok && res.data?.single_points_of_failure?.[0]) {
      setOs4Spof(res.data.single_points_of_failure[0]);
    }
  }

  async function loadOs7() {
    onLoopStep("measure");
    const res = await apiFetch<{ items: { action_id: string; target: string; state: string; recovery_suggestion: string }[] }>(
      "/api/v1/business-os/proof/receipts",
      {},
      token,
    );
    if (res.ok && res.data) {
      setOs7Receipts(res.data.items);
    }
  }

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

        {activeModule === "OS1" && (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={runOs1Scan}
              className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1.5 text-type-xs font-medium text-accent-emerald hover:bg-canvas"
            >
              Run PrairieLink Scan (CSV)
            </button>
            {os1Error && (
              <div className="rounded border border-hairline border-denied-border bg-denied-surface p-2.5 text-type-xs text-denied">
                {os1Error}
              </div>
            )}
            {os1Receipt && (
              <div className="rounded border border-hairline border-verified-border bg-verified-surface p-2.5 text-type-xs text-verified">
                {os1Receipt}
              </div>
            )}
            {os1Result && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2 text-type-xs">
                  <span className="rounded border border-hairline border-failed-border bg-failed-surface px-2 py-0.5 text-failed">
                    {os1Result.issues.filter((i) => i.outcome === "alert").length} Alerts
                  </span>
                  <span className="rounded border border-hairline border-pending-border bg-pending-surface px-2 py-0.5 text-pending">
                    {os1Result.issues.filter((i) => i.outcome === "suppressed").length} Suppressed
                  </span>
                  <span className="rounded border border-hairline border-acknowledged-unverified-border bg-acknowledged-unverified-surface px-2 py-0.5 text-acknowledged-unverified">
                    {os1Result.source_health.length} Stale Source
                  </span>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {os1Result.issues.map((issue) => (
                    <div key={issue.record_id} className="flex items-center justify-between rounded border border-hairline border-line bg-surface p-2.5 text-type-xs">
                      <div>
                        <span className="font-mono font-semibold">{issue.record_id}</span> · {issue.rule}
                      </div>
                      {issue.outcome === "alert" ? (
                        <button
                          type="button"
                          onClick={() => proposeAndApprove(issue.record_id)}
                          className="rounded border border-hairline border-control px-2 py-0.5 text-ink hover:bg-raised"
                        >
                          Propose &amp; Approve
                        </button>
                      ) : (
                        <span className="text-muted">suppressed</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeModule === "OS2" && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-4 md:grid-cols-3">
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
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runOs2}
                className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1.5 text-type-xs font-medium text-accent-emerald"
              >
                Calculate via Decision Lab API
              </button>
              {os2Result && (
                <span className="font-mono text-type-xs text-accent-emerald">
                  Option: {os2Result.lower_cost_option} · Savings: ${os2Result.automation_savings}
                </span>
              )}
            </div>
          </div>
        )}

        {activeModule === "OS3" && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => runOs3(false)}
                className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1.5 text-type-xs text-accent-emerald"
              >
                Publish Estimate Tracker (Valid AppSpec)
              </button>
              <button
                type="button"
                onClick={() => runOs3(true)}
                className="rounded border border-hairline border-failed-border bg-surface px-3 py-1.5 text-type-xs text-failed"
              >
                Test Malicious Code Injection (Expected 422)
              </button>
            </div>
            {os3Log && (
              <div className="rounded border border-hairline border-line bg-surface p-2.5 font-mono text-type-xs text-ink">
                {os3Log}
              </div>
            )}
          </div>
        )}

        {activeModule === "OS4" && (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={runOs4}
              className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1.5 text-type-xs text-accent-emerald"
            >
              Simulate Absence &amp; Detect SPOF
            </button>
            {os4Spof && (
              <div className="rounded border border-hairline border-line bg-surface p-3 text-type-xs">
                <div>
                  <span className="font-semibold text-failed">SPOF Detected:</span>{" "}
                  <span className="font-mono">{os4Spof.node_id}</span>
                </div>
                <div className="mt-1 text-muted">
                  Blocked steps: <span className="font-mono text-ink">{os4Spof.blocked_nodes.join(" → ")}</span>
                </div>
                <div className="mt-1 text-muted">
                  Backup candidates: <span className="font-mono text-accent-emerald">{os4Spof.suggested_backup_roles.join(", ")}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {(activeModule === "OS5" || activeModule === "OS6") && (
          <div className="mt-4 rounded border border-hairline border-line bg-surface p-3 text-type-xs text-muted">
            {activeModule === "OS5"
              ? "Multi-org Restoration Case RESTORE-TEST-01: Customer, Contractor, and Observer field projections enforced; single-use invite tokens + instant consent revocation."
              : "Buying Cooperative: 3 supplier offers, opt-in/decline/reversal audited; tenant private views never expose competitor prices or commitments."}
          </div>
        )}

        {activeModule === "OS7" && (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={loadOs7}
              className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1.5 text-type-xs text-accent-emerald"
            >
              Refresh Proof-of-Results Ledger
            </button>
            {os7Receipts && (
              <div className="space-y-1.5">
                {os7Receipts.length === 0 ? (
                  <p className="text-type-xs text-muted">No actions recorded yet—approve an issue in OS1 to emit a live receipt.</p>
                ) : (
                  os7Receipts.map((r) => (
                    <div key={r.action_id} className="rounded border border-hairline border-line bg-surface p-2.5 text-type-xs">
                      <span className="font-mono font-semibold">{r.target}</span> ·{" "}
                      <span className="text-accent-emerald">{r.state}</span> · {r.recovery_suggestion}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
