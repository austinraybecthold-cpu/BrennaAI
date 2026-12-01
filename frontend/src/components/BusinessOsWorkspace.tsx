"use client";

import { useCallback, useEffect, useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";
import { AiWarRoom } from "./AiWarRoom";
import { BreakEvenChart, ContinuityGraphSvg } from "./Charts";
import { CheckCircleIcon, CopyButton, LayersIcon, ShieldCheckIcon } from "./Icons";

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

interface ReceiptItem {
  action_id: string;
  target: string;
  state: string;
  receipt_id: string | null;
  bundle_hash: string | null;
  evidence_result: string | null;
  recovery_suggestion: string;
}

interface Props {
  token: string | null;
  onLoopStep: (step: string) => void;
}

export function BusinessOsWorkspace({ token, onLoopStep }: Props) {
  const [activeModule, setActiveModule] = useState<OsModuleKey>("OS1");
  const [os1Csv, setOs1Csv] = useState<string>(SAMPLE_OS1_CSV);
  const [showCsvEditor, setShowCsvEditor] = useState(false);
  const [os1Result, setOs1Result] = useState<ImmuneResult | null>(null);
  const [os1Error, setOs1Error] = useState<string | null>(null);
  const [os1Receipt, setOs1Receipt] = useState<string | null>(null);
  const [os6Decision, setOs6Decision] = useState<"pending" | "opted_in" | "declined" | "reversed">("pending");

  const [hireMonthly, setHireMonthly] = useState("3000");
  const [autoMonthly, setAutoMonthly] = useState("500");
  const [horizonMonths, setHorizonMonths] = useState("12");
  const [os2Result, setOs2Result] = useState<{ hire_total: string; automation_total: string; automation_savings: string; lower_cost_option: string } | null>(null);

  const [os3Log, setOs3Log] = useState<string | null>(null);
  const [os3Published, setOs3Published] = useState(false);
  const [os4Spof, setOs4Spof] = useState<{ node_id: string; blocked_nodes: string[]; suggested_backup_roles: string[] } | null>(null);
  const [os5ObserverConsent, setOs5ObserverConsent] = useState(true);
  const [os5Views, setOs5Views] = useState<Record<string, { allowed: boolean; detail?: string; fields: Record<string, string> }> | null>(null);
  const [os6Commitments, setOs6Commitments] = useState<{ offer_id: string; status: string; own_units: number; own_unit_price_usd?: string }[]>([]);
  const [os7Receipts, setOs7Receipts] = useState<ReceiptItem[] | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptItem | null>(null);
  const [showRawReceipt, setShowRawReceipt] = useState(false);

  const loadOs5Views = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<{ observer_active: boolean; views: Record<string, { allowed: boolean; detail?: string; fields: Record<string, string> }> }>(
      "/api/v1/business-os/resolution/RESTORE-TEST-01/views",
      {},
      token,
    );
    if (res.ok && res.data) {
      setOs5ObserverConsent(res.data.observer_active);
      setOs5Views(res.data.views);
    }
  }, [token]);

  useEffect(() => {
    loadOs5Views();
  }, [loadOs5Views]);

  const current = publicSiteCopy.businessOs.modules[activeModule];

  async function runOs1Scan() {
    onLoopStep("detect");
    setOs1Error(null);
    const res = await apiFetch<ImmuneResult>(
      "/api/v1/business-os/immune/ingest",
      { method: "POST", body: JSON.stringify({ csv_text: os1Csv, as_of: "2026-12-01T12:00:00Z" }) },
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
    const appr = await apiFetch<{ action_id: string; state: string; approval_id: string }>(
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
      setOs1Receipt(`Action ${prop.data.id.slice(0, 8)}… approved & queued · Receipt emitted to OS7.`);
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

  async function runOs3(action: "publish" | "rollback" | "malicious") {
    onLoopStep("propose");
    if (action === "rollback") {
      const rb = await apiFetch<{ version: number; status: string }>("/api/v1/business-os/app-builder/estimate_tracker/rollback", { method: "POST" }, token);
      if (rb.ok && rb.data) {
        setOs3Log(`Rolled back Estimate Tracker to v${rb.data.version} (${rb.data.status}).`);
      } else {
        setOs3Log(`Rollback info: ${rb.error}`);
      }
      return;
    }
    const appspec =
      action === "malicious"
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
      setOs3Published(true);
      setOs3Log(`Published Estimate Tracker v${res.data.version} (declarative allowlist verified).`);
      onLoopStep("independently verify");
    } else {
      setOs3Log(`Declarative Guardrail Blocked (HTTP ${res.status}): ${res.error}`);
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

  async function toggleOs5Consent() {
    if (!token) return;
    const next = !os5ObserverConsent;
    const res = await apiFetch<{ observer_active: boolean; views: Record<string, { allowed: boolean; detail?: string; fields: Record<string, string> }> }>(
      `/api/v1/business-os/resolution/RESTORE-TEST-01/observer-consent?active=${next}`,
      { method: "POST" },
      token,
    );
    if (res.ok && res.data) {
      setOs5ObserverConsent(res.data.observer_active);
      setOs5Views(res.data.views);
      onLoopStep(next ? "authorize" : "recover");
    }
  }

  async function runOs6Decision(action: "opt_in" | "decline" | "reverse") {
    if (!token) return;
    const res = await apiFetch<{ commitments: { offer_id: string; status: string; own_units: number; own_unit_price_usd?: string }[] }>(
      "/api/v1/business-os/buying-coop/decision",
      {
        method: "POST",
        body: JSON.stringify({ action, offer_id: "OFFER-TIER3", units: 10, commitment_id: "ui-coop-1" }),
      },
      token,
    );
    if (res.ok && res.data) {
      setOs6Commitments(res.data.commitments);
      setOs6Decision(action === "opt_in" ? "opted_in" : action === "decline" ? "declined" : "reversed");
      onLoopStep(action === "opt_in" ? "authorize" : action === "reverse" ? "recover" : "compare");
    }
  }

  async function loadOs7() {
    onLoopStep("measure");
    const res = await apiFetch<{ items: ReceiptItem[] }>("/api/v1/business-os/proof/receipts", {}, token);
    if (res.ok && res.data) {
      setOs7Receipts(res.data.items);
    }
  }

  function downloadBundle(r: ReceiptItem) {
    const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evidence-${r.action_id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const stageMeta: [OsModuleKey, string, boolean][] = [
    ["OS1", "Immune Scan", Boolean(os1Result)],
    ["OS2", "Decision Lab", Boolean(os2Result)],
    ["OS3", "Safe Builder", os3Published],
    ["OS4", "Continuity", Boolean(os4Spof)],
    ["OS5", os5ObserverConsent ? "3-Org Active" : "Redacted", true],
    ["OS6", os6Decision === "pending" ? "Co-Op Pool" : os6Decision, os6Decision !== "pending"],
    ["OS7", os7Receipts?.length ? `${os7Receipts.length} Receipts` : "Proof Vault", Boolean(os7Receipts?.length)],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-type-xs font-semibold uppercase tracking-wider text-accent-champagne">
            <LayersIcon className="h-4 w-4" />
            {publicSiteCopy.businessOs.tagline}
          </p>
          <p className="mt-1 text-type-sm text-muted">{publicSiteCopy.businessOs.onboarding.description}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-verified-border bg-verified-surface px-3 py-1 font-mono text-type-xs text-verified">
          <ShieldCheckIcon className="h-3.5 w-3.5" />
          No Wallet Required
        </span>
      </div>

      {/* Unified Signature 7-Stage Connected Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7" role="tablist" aria-label="Business OS 7-Stage Stepper">
        {stageMeta.map(([key, subtitle, done]) => {
          const selected = activeModule === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveModule(key)}
              className={`rounded-xl border border-hairline p-3 text-left transition-all duration-200 ${
                selected
                  ? "border-accent-emerald bg-raised text-ink shadow-md"
                  : done
                    ? "border-verified-border/60 bg-verified-surface/40 text-verified"
                    : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              <div className="flex items-center justify-between font-mono text-type-xs font-bold">
                <span>{key}</span>
                {done && <CheckCircleIcon className="h-3.5 w-3.5 text-accent-emerald" />}
              </div>
              <div className="mt-1 truncate text-[11px] font-medium">{subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Active Stage Workspace */}
      <div className="card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {activeModule}: {current.name}
            </h2>
            <p className="text-type-sm text-muted">{current.summary}</p>
          </div>
          <span className="rounded-full border border-hairline border-line bg-surface px-3 py-1 text-type-xs text-muted">
            {current.stage}
          </span>
        </div>

        {activeModule === "OS1" && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runOs1Scan}
                className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow transition hover:opacity-90"
              >
                Scan Operations Ledger
              </button>
              <button
                type="button"
                onClick={() => setShowCsvEditor((s) => !s)}
                className="rounded-full border border-hairline border-control bg-surface px-4 py-2 text-type-xs text-muted hover:text-ink"
              >
                {showCsvEditor ? "Hide Ledger Input" : "Paste Custom Records"}
              </button>
            </div>
            {showCsvEditor && (
              <div className="space-y-2 rounded-xl border border-hairline border-line bg-surface p-3">
                <textarea
                  value={os1Csv}
                  onChange={(e) => setOs1Csv(e.target.value)}
                  rows={5}
                  aria-label="Custom OS1 CSV input"
                  className="w-full rounded-xl border border-hairline border-control bg-raised p-2.5 font-mono text-type-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => setOs1Csv(SAMPLE_OS1_CSV)}
                  className="text-type-xs text-accent-champagne underline"
                >
                  Restore Default Sample Records
                </button>
              </div>
            )}
            {os1Error && (
              <div className="rounded-xl border border-hairline border-denied-border bg-denied-surface p-3 text-type-xs text-denied">
                {os1Error}
              </div>
            )}
            {os1Receipt && (
              <div className="rounded-xl border border-hairline border-verified-border bg-verified-surface p-3 text-type-xs text-verified">
                {os1Receipt}
              </div>
            )}
            {os1Result && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2 text-type-xs font-mono">
                  <span className="rounded-full border border-hairline border-failed-border bg-failed-surface px-3 py-0.5 text-failed">
                    {os1Result.issues.filter((i) => i.outcome === "alert").length} Active Exceptions
                  </span>
                  <span className="rounded-full border border-hairline border-line bg-surface px-3 py-0.5 text-muted">
                    {os1Result.issues.filter((i) => i.outcome === "suppressed").length} Snoozed
                  </span>
                </div>
                <div className="space-y-1.5">
                  {os1Result.issues.map((issue) => (
                    <div key={issue.record_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline border-line bg-surface p-3 text-type-xs">
                      <div>
                        <span className="font-mono font-semibold text-ink">{issue.record_id}</span> ·{" "}
                        <span className="text-muted">{issue.rule}</span>
                      </div>
                      {issue.outcome === "alert" ? (
                        <button
                          type="button"
                          onClick={() => proposeAndApprove(issue.record_id)}
                          className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-3 py-1 font-medium text-verified hover:opacity-90"
                        >
                          Approve Follow-Up &amp; Receipt
                        </button>
                      ) : (
                        <span className="font-mono text-muted">Snoozed</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeModule === "OS2" && (
          <div className="space-y-3 pt-1">
            <div className="grid gap-3 md:grid-cols-3">
              <label className="text-type-xs text-muted">
                Monthly Staffing Cost ($)
                <input
                  type="number"
                  value={hireMonthly}
                  onChange={(e) => setHireMonthly(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline border-control bg-surface px-3 py-1.5 font-mono text-ink"
                />
              </label>
              <label className="text-type-xs text-muted">
                Monthly Automation Cost ($)
                <input
                  type="number"
                  value={autoMonthly}
                  onChange={(e) => setAutoMonthly(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline border-control bg-surface px-3 py-1.5 font-mono text-ink"
                />
              </label>
              <label className="text-type-xs text-muted">
                Horizon (Months)
                <input
                  type="number"
                  value={horizonMonths}
                  onChange={(e) => setHorizonMonths(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline border-control bg-surface px-3 py-1.5 font-mono text-ink"
                />
              </label>
            </div>
            <BreakEvenChart
              months={Number(horizonMonths || 12)}
              hireMonthly={Number(hireMonthly || 0)}
              autoMonthly={Number(autoMonthly || 0)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runOs2}
                className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow"
              >
                Run Break-Even Model
              </button>
              {os2Result && (
                <span className="font-mono text-type-xs text-accent-emerald">
                  Optimal Path: {os2Result.lower_cost_option.toUpperCase()} · Net Savings: ${Number(os2Result.automation_savings).toLocaleString()}
                </span>
              )}
            </div>
          </div>
        )}

        {activeModule === "OS3" && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => runOs3("publish")}
                className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow"
              >
                Publish Estimate Tracker
              </button>
              <button
                type="button"
                onClick={() => runOs3("rollback")}
                className="rounded-full border border-hairline border-control bg-surface px-4 py-2 text-type-xs text-ink"
              >
                Rollback Version
              </button>
              <button
                type="button"
                onClick={() => runOs3("malicious")}
                className="rounded-full border border-hairline border-failed-border bg-surface px-4 py-2 text-type-xs text-failed"
              >
                Attempt Restricted Script Injection
              </button>
            </div>
            {os3Log && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-3 font-mono text-type-xs text-ink">
                {os3Log}
              </div>
            )}
            {os3Published && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-4 space-y-2">
                <div className="text-type-xs font-semibold text-accent-champagne">Verified Declarative App Preview</div>
                <div className="grid gap-2 text-type-xs md:grid-cols-2">
                  <div className="rounded-lg border border-hairline border-line bg-raised p-2.5">
                    Allowlisted Block: <span className="font-mono">Table</span> · Estimates Queue
                  </div>
                  <div className="rounded-lg border border-hairline border-line bg-raised p-2.5">
                    Allowlisted Block: <span className="font-mono">Form</span> · Approval-Gated Publish
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeModule === "OS4" && (
          <div className="space-y-3 pt-1">
            <ContinuityGraphSvg spofNode={os4Spof?.node_id ?? null} />
            <button
              type="button"
              onClick={runOs4}
              className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow"
            >
              Simulate Absence &amp; Detect SPOF
            </button>
            {os4Spof && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-4 text-type-xs space-y-1">
                <div>
                  <span className="font-semibold text-failed">Single Point of Failure Isolated:</span>{" "}
                  <span className="font-mono text-ink">{os4Spof.node_id}</span> · Downstream stalled:{" "}
                  <span className="font-mono text-ink">{os4Spof.blocked_nodes.join(" → ")}</span>
                </div>
                <div className="text-muted">
                  Recommended backup coverage:{" "}
                  <span className="font-mono text-accent-emerald">{os4Spof.suggested_backup_roles.join(", ")}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {activeModule === "OS5" && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline border-line bg-surface p-4 text-type-xs">
              <div>
                <span className="font-semibold text-ink">Shared Restoration Job #4092</span>{" "}
                <span className="text-muted">· Field-Scoped 3-Organization Visibility Matrix</span>
              </div>
              <button
                type="button"
                onClick={toggleOs5Consent}
                className={`rounded-full border border-hairline px-3.5 py-1 font-medium transition ${
                  os5ObserverConsent
                    ? "border-verified-border bg-verified-surface text-verified"
                    : "border-denied-border bg-denied-surface text-denied"
                }`}
              >
                Observer Access: {os5ObserverConsent ? "Permitted (Click to Revoke)" : "Revoked (403 Enforced)"}
              </button>
            </div>
            {os5Views && (
              <div className="grid gap-3 md:grid-cols-3">
                {(["customer", "contractor", "observer"] as const).map((role) => {
                  const view = os5Views[role];
                  return (
                    <div
                      key={role}
                      className={`rounded-xl border border-hairline p-4 text-type-xs space-y-2 ${
                        view?.allowed ? "border-line bg-surface" : "border-denied-border bg-denied-surface"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-semibold uppercase">
                        <span>{role}</span>
                        <span className={view?.allowed ? "text-verified" : "text-denied"}>
                          {view?.allowed ? "Permitted" : "Access Denied"}
                        </span>
                      </div>
                      {view?.allowed ? (
                        <ul className="space-y-1 font-mono text-[11px]">
                          {Object.entries(view.fields).map(([k, v]) => (
                            <li key={k} className="flex justify-between gap-2 border-t border-hairline border-line/40 pt-1">
                              <span className="text-muted">{k}:</span>
                              <span className="text-right text-ink">{v}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="font-mono text-denied">
                          [REDACTED] · {view?.detail ?? "Role consent revoked"}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeModule === "OS6" && (
          <div className="space-y-3 rounded-xl border border-hairline border-line bg-surface p-4 text-type-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-ink">Confidential Group Purchasing Pool</div>
                <div className="text-muted">
                  3 volume tiers ($40.00 base → $38.50 → $36.00 tier). Peer commitments and competitor pricing never leak.
                </div>
              </div>
              <span className="rounded-full border border-hairline border-accent-champagne px-3 py-0.5 font-mono text-accent-champagne">
                State: {os6Decision}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => runOs6Decision("opt_in")}
                className="rounded-full bg-accent-emerald px-4 py-1.5 font-semibold text-canvas shadow"
              >
                Join $36.00 Volume Tier
              </button>
              <button
                type="button"
                onClick={() => runOs6Decision("decline")}
                className="rounded-full border border-hairline border-control bg-raised px-4 py-1.5 text-ink"
              >
                Decline Offer
              </button>
              <button
                type="button"
                onClick={() => runOs6Decision("reverse")}
                className="rounded-full border border-hairline border-denied-border bg-denied-surface px-4 py-1.5 text-denied"
              >
                Reverse Commitment (Audited)
              </button>
            </div>
            {os6Commitments.length > 0 && (
              <div className="rounded-xl border border-hairline border-line bg-raised p-3 font-mono text-[11px] text-ink">
                Private Commitment Ledger: Volume Tier 3 · Status:{" "}
                <span className="text-accent-emerald">{os6Commitments[os6Commitments.length - 1].status}</span> · Units:{" "}
                {os6Commitments[os6Commitments.length - 1].own_units}
                {os6Commitments[os6Commitments.length - 1].own_unit_price_usd
                  ? ` · Locked Unit Price: $${os6Commitments[os6Commitments.length - 1].own_unit_price_usd}`
                  : ""}
              </div>
            )}
          </div>
        )}

        {activeModule === "OS7" && (
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={loadOs7}
              className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow"
            >
              Load Cryptographic Proof Ledger
            </button>
            {os7Receipts && (
              <div className="space-y-2">
                {os7Receipts.map((r) => (
                  <div key={r.action_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline border-line bg-surface p-3 text-type-xs">
                    <div>
                      <span className="font-mono font-semibold text-ink">{r.target}</span> ·{" "}
                      <span className="font-mono text-verified">{r.state}</span> ·{" "}
                      <span className="text-muted">{r.recovery_suggestion}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedReceipt(r)}
                      className="rounded-full border border-hairline border-control bg-raised px-3 py-1 font-medium text-ink hover:border-accent-champagne"
                    >
                      Inspect Certificate
                    </button>
                  </div>
                ))}
              </div>
            )}
            {selectedReceipt && (
              <div className="rounded-xl border border-hairline border-accent-champagne/60 bg-surface p-4 text-type-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-2.5">
                  <span className="font-semibold text-accent-champagne">Cryptographic Verification Certificate</span>
                  <div className="flex items-center gap-2">
                    <CopyButton value={selectedReceipt.bundle_hash ?? selectedReceipt.action_id} label="Copy Digest" />
                    <button
                      type="button"
                      onClick={() => downloadBundle(selectedReceipt)}
                      className="rounded-full border border-hairline border-accent-emerald bg-verified-surface px-3 py-0.5 font-medium text-verified"
                    >
                      Download JSON Proof
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 font-mono text-[11px]">
                  <div>
                    <span className="text-muted">Action ID:</span> <span className="text-ink">{selectedReceipt.action_id.slice(0, 16)}…</span>
                  </div>
                  <div>
                    <span className="text-muted">Target:</span> <span className="text-ink">{selectedReceipt.target}</span>
                  </div>
                  <div>
                    <span className="text-muted">Lifecycle State:</span> <span className="text-verified">{selectedReceipt.state}</span>
                  </div>
                  <div>
                    <span className="text-muted">Recovery Status:</span> <span className="text-ink">{selectedReceipt.recovery_suggestion}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRawReceipt((v) => !v)}
                  className="font-mono text-[11px] text-muted underline hover:text-ink"
                >
                  {showRawReceipt ? "Hide Raw Payload" : "View Raw Payload"}
                </button>
                {showRawReceipt && (
                  <pre className="overflow-x-auto rounded-lg border border-hairline border-line bg-raised p-2.5 font-mono text-[11px] text-ink">
                    {JSON.stringify(selectedReceipt, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <AiWarRoom
        title="Business OS Specialist Council"
        subtitle="Convene Operations, Finance, Governance, and Chief of Staff specialists across OS1–OS7 in real time."
        endpointPath={`/api/v1/business-os/war-room/stream?module=${activeModule}`}
        quickPrompts={[
          "Solve stale leads & billing bottlenecks across OS1",
          "Evaluate hire vs. automate ROI and SPOF risk",
          "Check governance & OS7 receipt readiness for dispatch",
        ]}
        token={token}
        onStart={() => onLoopStep("investigate")}
        actionButtonLabel="Stage Governed ActionRequest from Council"
        onStageAction={() => {
          proposeAndApprove(`COUNCIL-${activeModule}`);
          setActiveModule("OS7");
          loadOs7();
        }}
      />
    </div>
  );
}
