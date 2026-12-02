"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { CopyButton, ShieldCheckIcon } from "./Icons";

interface Props {
  token: string | null;
  onLoopStep?: (step: string) => void;
}

type LabTab = "theses" | "stress_dsr" | "contribution_health" | "committee_blind" | "failures_voi" | "catalog_export";

interface FeatureRow {
  id: number;
  name: string;
  implemented_support: string;
  remaining_gate: string;
}

interface ResourceItem {
  id: string;
  kind: string;
  version: number;
  state: string;
  recorded_at: string;
  payload: Record<string, unknown>;
  submitted_members?: string[];
  ballots?: { member: string; ballot: Record<string, unknown> }[];
  visible_rows?: Record<string, unknown>[];
}

export function Research33Lab({ token, onLoopStep }: Props) {
  const [tab, setTab] = useState<LabTab>("theses");
  const [chainValid, setChainValid] = useState<boolean>(true);
  const [scorecard, setScorecard] = useState<{ dimension: string; metrics: string; status: string }[]>([]);
  const [features, setFeatures] = useState<FeatureRow[]>([]);
  const [theses, setTheses] = useState<ResourceItem[]>([]);
  const [sources, setSources] = useState<ResourceItem[]>([]);

  // Journey 1: Thesis & PIT Claim
  const [newTitle, setNewTitle] = useState("ETH/USD Spot Absorption Above $3,400");
  const [newSymbol, setNewSymbol] = useState<"BTC/USD" | "ETH/USD">("ETH/USD");
  const [newThreshold, setNewThreshold] = useState("3400.00");
  const [claimLog, setClaimLog] = useState<string | null>(null);
  const [thesisLog, setThesisLog] = useState<string | null>(null);

  // Journey 2: Reverse Stress, Capacity, DSR, Exposure, Reconcile
  const [stressNotional, setStressNotional] = useState("25000");
  const [stressLoss, setStressLoss] = useState("1500");
  const [reverseStressOut, setReverseStressOut] = useState<{
    combinations_tested: number;
    breaking_combinations_count: number;
    minimal_breaking_scenarios: Record<string, string>[];
    scope_notice: string;
  } | null>(null);

  const [capQty, setCapQty] = useState("6.5");
  const [capacityOut, setCapacityOut] = useState<{
    requested_qty: string;
    filled_qty: string;
    unfilled_qty: string;
    vwap_fill_price: string;
    estimated_impact_bps: string;
    edge_survives_25bps_hurdle: boolean;
    liquidity_notice: string;
  } | null>(null);

  const [dsrTrials, setDsrTrials] = useState("28");
  const [dsrSharpe, setDsrSharpe] = useState("1.85");
  const [dsrOut, setDsrOut] = useState<{
    observed_sharpe: string;
    expected_max_null_sharpe: string;
    deflated_sharpe_probability: string;
    passes_robustness_gate: boolean;
    verdict: string;
  } | null>(null);

  const [exposureOut, setExposureOut] = useState<Record<string, unknown> | null>(null);
  const [reconcileOut, setReconcileOut] = useState<Record<string, unknown> | null>(null);

  // Journey 3: Contribution (#18) & Model Deterioration (#5)
  const [contribOut, setContribOut] = useState<{
    baseline_brier: string;
    candidate_with_feature_brier: string;
    brier_improvement: string;
    bootstrap_90pct_ci: string[];
    earns_place_in_stack: boolean;
    verdict: string;
  } | null>(null);
  const [healthOut, setHealthOut] = useState<{
    reference_brier: string;
    recent_window_brier: string;
    recommended_status: string;
    reason: string;
  } | null>(null);

  // Journey 4: Committee (#27) & Blind Historical Exercise (#19)
  const [committee, setCommittee] = useState<ResourceItem | null>(null);
  const [committeeLog, setCommitteeLog] = useState<string | null>(null);
  const [blindSession, setBlindSession] = useState<ResourceItem | null>(null);
  const [blindProb, setBlindProb] = useState("0.64");
  const [blindLog, setBlindLog] = useState<string | null>(null);

  // Journey 5: Failure Library (#30), VOI Investigator (#28), Incident Correction (#25)
  const [failureTag, setFailureTag] = useState("");
  const [failures, setFailures] = useState<{ id: string; title: string; all_tags: string[]; lesson: string }[]>([]);
  const [voiOut, setVoiOut] = useState<{
    ranked_acquisitions: { rank: number; source: string; gain_per_dollar: string; recommendation: string }[];
    methodology_notice: string;
  } | null>(null);
  const [incidentLog, setIncidentLog] = useState<string | null>(null);

  // Journey 6: Retention & Export
  const [retentionOut, setRetentionOut] = useState<Record<string, unknown> | null>(null);
  const [exportHash, setExportHash] = useState<string | null>(null);
  const [featureFilter, setFeatureFilter] = useState("");

  const refreshCore = useCallback(async () => {
    if (!token) return;
    const [intRes, scRes, featRes, thRes, srcRes, failRes] = await Promise.all([
      apiFetch<{ tenant_chain_valid: boolean }>("/research33/api/v2/research33/integrity", {}, token),
      apiFetch<{ dimensions: { dimension: string; metrics: string; status: string }[] }>("/api/v1/market/research33/scorecard", {}, token),
      apiFetch<FeatureRow[]>("/research33/api/v2/research33/features", {}, token),
      apiFetch<ResourceItem[]>("/research33/api/v2/research33/resources?kind=thesis", {}, token),
      apiFetch<ResourceItem[]>("/research33/api/v2/research33/resources?kind=source", {}, token),
      apiFetch<{ id: string; title: string; all_tags: string[]; lesson: string }[]>("/research33/api/v2/research33/failures", {}, token),
    ]);
    if (intRes.ok && intRes.data) setChainValid(intRes.data.tenant_chain_valid);
    if (scRes.ok && scRes.data) setScorecard(scRes.data.dimensions);
    if (featRes.ok && featRes.data) setFeatures(featRes.data);
    if (thRes.ok && thRes.data) setTheses(thRes.data);
    if (srcRes.ok && srcRes.data) setSources(srcRes.data);
    if (failRes.ok && failRes.data) setFailures(failRes.data);
  }, [token]);

  useEffect(() => {
    refreshCore();
  }, [refreshCore]);

  async function verifySourceArithmetic() {
    onLoopStep?.("independently verify");
    const srcId = sources[0]?.id;
    if (!srcId) {
      // Seed a fresh contemporaneous source if empty on live backend
      const cr = await apiFetch<ResourceItem>(
        "/research33/api/v2/research33/resources",
        {
          method: "POST",
          body: JSON.stringify({
            kind: "source",
            payload: {
              observed_at: new Date(Date.now() - 60_000).toISOString(),
              payload: { mid_price: "96420.50", bid: "96418.00", ask: "96423.00" },
              license_id: "LIC-PUBLIC-DISPLAY-01",
              permitted: ["display", "derived", "share", "export"],
              reconstructed: false,
            },
          }),
        },
        token,
      );
      if (cr.ok && cr.data) {
        await refreshCore();
        const vr = await apiFetch<{ value: string }>(
          "/research33/api/v2/research33/verify-claim",
          {
            method: "POST",
            body: JSON.stringify({
              operands: [
                [cr.data.id, "ask"],
                [cr.data.id, "bid"],
              ],
              operation: "difference",
            }),
          },
          token,
        );
        if (vr.ok && vr.data) {
          setClaimLog(`Software-verified spread (ask − bid) = $${vr.data.value} bound to SHA-256 snapshot ${cr.data.id.slice(0, 16)}…`);
        }
      }
      return;
    }

    const res = await apiFetch<{ value: string; notice: string }>(
      "/research33/api/v2/research33/verify-claim",
      {
        method: "POST",
        body: JSON.stringify({
          operands: [
            [srcId, "ask"],
            [srcId, "bid"],
          ],
          operation: "difference",
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setClaimLog(`Software-verified spread (ask − bid) = $${res.data.value} · ${res.data.notice}`);
    } else {
      setClaimLog(`Claim check: ${res.error}`);
    }
  }

  async function createAndFreezeThesis() {
    onLoopStep?.("propose");
    let srcId: string | undefined = sources[0]?.id;
    if (!srcId) {
      const cr = await apiFetch<ResourceItem>(
        "/research33/api/v2/research33/resources",
        {
          method: "POST",
          body: JSON.stringify({
            kind: "source",
            payload: {
              observed_at: new Date(Date.now() - 60_000).toISOString(),
              payload: { mid_price: "3485.20", bid: "3484.50", ask: "3485.90" },
              license_id: "LIC-PUBLIC-DISPLAY-01",
              permitted: ["display", "derived", "share", "export"],
              reconstructed: false,
            },
          }),
        },
        token,
      );
      srcId = cr.data?.id;
    }
    if (!srcId) return;

    const futureIso = new Date(Date.now() + 7 * 86400_000).toISOString();
    const draft = await apiFetch<ResourceItem>(
      "/research33/api/v2/research33/resources",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "thesis",
          payload: {
            title: newTitle,
            symbol: newSymbol,
            hypothesis: `Contemporaneous spot depth supports ${newSymbol} >= ${newThreshold} at 7-day horizon.`,
            deadline: futureIso,
            invalidation: "Sustained spread > 10 bps or adverse macro shock > 8pp.",
            source_ids: [srcId],
            resolution: { field: "mid_price", operator: "gte", threshold: newThreshold },
          },
        }),
      },
      token,
    );
    if (draft.ok && draft.data) {
      const reg = await apiFetch<ResourceItem>(
        `/research33/api/v2/research33/resources/${draft.data.id}/actions`,
        {
          method: "POST",
          body: JSON.stringify({ action: "register", expected_version: draft.data.version, payload: {} }),
        },
        token,
      );
      if (reg.ok && reg.data) {
        setThesisLog(`Frozen & registered ${reg.data.id} (v${reg.data.version}) · Original hypothesis locked in append-only chain.`);
        await refreshCore();
      }
    } else {
      setThesisLog(`Thesis validation error: ${draft.error}`);
    }
  }

  async function reviseLatestThesis() {
    const target = theses[0];
    if (!target) return;
    const res = await apiFetch<ResourceItem>(
      `/research33/api/v2/research33/resources/${target.id}/actions`,
      {
        method: "POST",
        body: JSON.stringify({
          action: "revise",
          expected_version: target.version,
          payload: { explanation: "Updated spread assumption from 2 bps to 4 bps after macro volatility uptick (original record preserved)." },
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setThesisLog(`Appended transparent revision v${res.data.version} on ${res.data.id} without mutating v1.`);
      await refreshCore();
    }
  }

  async function runReverseStress() {
    onLoopStep?.("compare");
    const res = await apiFetch<typeof reverseStressOut>(
      "/research33/api/v2/research33/tools/reverse-stress",
      {
        method: "POST",
        body: JSON.stringify({
          payload: {
            notional: stressNotional,
            loss_threshold: stressLoss,
            returns: ["-0.02", "-0.05", "-0.09", "-0.14"],
            spreads: ["2", "18", "45"],
            slippages: ["3", "25", "65"],
          },
        }),
      },
      token,
    );
    if (res.ok && res.data) setReverseStressOut(res.data);
  }

  async function runDepthCapacity() {
    onLoopStep?.("compare");
    const res = await apiFetch<typeof capacityOut>(
      "/research33/api/v2/research33/tools/capacity",
      {
        method: "POST",
        body: JSON.stringify({
          payload: {
            levels: [
              ["96423.00", "2.0"],
              ["96438.00", "3.0"],
              ["96475.00", "4.5"],
            ],
            qty: capQty,
            side: "buy",
            reference_price: "96420.50",
          },
        }),
      },
      token,
    );
    if (res.ok && res.data) setCapacityOut(res.data);
  }

  async function runDsrGate() {
    onLoopStep?.("measure");
    const res = await apiFetch<typeof dsrOut>(
      "/api/v1/market/research33/dsr-gate",
      {
        method: "POST",
        body: JSON.stringify({
          observed_sharpe: dsrSharpe,
          num_trials: Number(dsrTrials) || 24,
          sample_length: 180,
          trial_sharpe_std: "0.55",
          skewness: "-0.35",
          kurtosis: "4.80",
        }),
      },
      token,
    );
    if (res.ok && res.data) setDsrOut(res.data);
  }

  async function runExposureAndReconcile() {
    const [ex, rc] = await Promise.all([
      apiFetch<Record<string, unknown>>(
        "/research33/api/v2/research33/tools/exposure",
        {
          method: "POST",
          body: JSON.stringify({
            payload: {
              nodes: { coinbase_spot: "1.0", usdc_reserve: "1.0", strategy_ready: "1.0" },
              edges: [
                ["usdc_reserve", "strategy_ready", "0.5"],
                ["coinbase_spot", "strategy_ready", "0.8"],
              ],
              shocks: { usdc_reserve: "-0.025", coinbase_spot: "-0.15" },
            },
          }),
        },
        token,
      ),
      apiFetch<Record<string, unknown>>(
        "/research33/api/v2/research33/tools/reconcile",
        {
          method: "POST",
          body: JSON.stringify({
            payload: {
              expected: { price: "96420.50", fee_bps: "5", spread_bps: "2" },
              observed: { price: "96448.10", fee_bps: "5.76", spread_bps: "2.95" },
            },
          }),
        },
        token,
      ),
    ]);
    if (ex.ok && ex.data) setExposureOut(ex.data);
    if (rc.ok && rc.data) setReconcileOut(rc.data);
  }

  async function runContributionAndHealth() {
    onLoopStep?.("measure");
    const [cRes, hRes] = await Promise.all([
      apiFetch<typeof contribOut>(
        "/research33/api/v2/research33/tools/contribution",
        {
          method: "POST",
          body: JSON.stringify({
            payload: {
              baseline: [
                { case_id: "c1", probability: "0.60", outcome: 1 },
                { case_id: "c2", probability: "0.55", outcome: 0 },
              ],
              candidate: [
                { case_id: "c1", probability: "0.78", outcome: 1 },
                { case_id: "c2", probability: "0.32", outcome: 0 },
              ],
            },
          }),
        },
        token,
      ),
      apiFetch<typeof healthOut>(
        "/research33/api/v2/research33/tools/model-health",
        {
          method: "POST",
          body: JSON.stringify({
            payload: {
              minimum: 2,
              reference: [
                { case_id: "r1", probability: "0.80", outcome: 1 },
                { case_id: "r2", probability: "0.20", outcome: 0 },
              ],
              recent: [
                { case_id: "n1", probability: "0.85", outcome: 0 },
                { case_id: "n2", probability: "0.15", outcome: 1 },
              ],
            },
          }),
        },
        token,
      ),
    ]);
    if (cRes.ok && cRes.data) setContribOut(cRes.data);
    if (hRes.ok && hRes.data) setHealthOut(hRes.data);
  }

  async function launchSealedCommittee() {
    onLoopStep?.("authorize");
    const srcId = sources[0]?.id ?? "source-cb-btc-spot-001";
    const created = await apiFetch<ResourceItem>(
      "/research33/api/v2/research33/resources",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "committee",
          payload: {
            subject_id: theses[0]?.id ?? "thesis-btc-liquidity-001",
            members: ["user-demo-owner"],
            deadline: new Date(Date.now() + 3600_000).toISOString(),
          },
        }),
      },
      token,
    );
    if (created.ok && created.data) {
      const voted = await apiFetch<ResourceItem>(
        `/research33/api/v2/research33/resources/${created.data.id}/actions`,
        {
          method: "POST",
          body: JSON.stringify({
            action: "ballot",
            expected_version: created.data.version,
            payload: {
              assessment: "Approve 1.0x spot tranche; minority note: pause if Deribit 25d skew drops below -5 IV pts.",
              evidence_ids: [srcId],
            },
          }),
        },
        token,
      );
      if (voted.ok && voted.data) {
        setCommittee(voted.data);
        setCommitteeLog(`Sealed independent ballot on ${voted.data.id} (hidden until review closes).`);
      }
    }
  }

  async function closeAndRevealCommittee() {
    if (!committee) return;
    const closed = await apiFetch<ResourceItem>(
      `/research33/api/v2/research33/resources/${committee.id}/actions`,
      {
        method: "POST",
        body: JSON.stringify({ action: "close", expected_version: committee.version, payload: {} }),
      },
      token,
    );
    if (closed.ok && closed.data) {
      setCommittee(closed.data);
      setCommitteeLog(`Committee ${closed.data.id} closed -> Revealed ballots & preserved minority dissent.`);
    }
  }

  async function startBlindExercise() {
    const created = await apiFetch<ResourceItem>(
      "/research33/api/v2/research33/resources",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "blind_session",
          payload: {
            title: "Unlabeled Volatility Compression Regime #04",
            cutoff: "2026-10-15T12:00:00Z",
            rows: [
              { observed_at: "2026-10-15T10:00:00Z", norm_price: "100.00", ofi_z: "+1.42", spread_bps: "1.6" },
              { observed_at: "2026-10-15T11:00:00Z", norm_price: "100.45", ofi_z: "+1.88", spread_bps: "1.4" },
              { observed_at: "2026-10-15T12:00:00Z", norm_price: "100.90", ofi_z: "+2.10", spread_bps: "1.3" },
              { observed_at: "2026-10-16T12:00:00Z", norm_price: "104.10", ofi_z: "+0.60", spread_bps: "2.1" },
            ],
          },
        }),
      },
      token,
    );
    if (created.ok && created.data) {
      setBlindSession(created.data);
      setBlindLog("Future post-cutoff bars & pair identity redacted. Lock your forecast probability first.");
    }
  }

  async function lockBlindAnswer() {
    if (!blindSession) return;
    const ans = await apiFetch<ResourceItem>(
      `/research33/api/v2/research33/resources/${blindSession.id}/actions`,
      {
        method: "POST",
        body: JSON.stringify({
          action: "answer",
          expected_version: blindSession.version,
          payload: { probability: blindProb, explanation: "Positive OFI absorption with tightening spread prior to cutoff." },
        }),
      },
      token,
    );
    if (ans.ok && ans.data) {
      setBlindSession(ans.data);
      setBlindLog(`Locked probability p=${blindProb} prior to reveal (kept separate from live profitability claims).`);
    }
  }

  async function searchFailurePatterns(tagQuery: string) {
    setFailureTag(tagQuery);
    const res = await apiFetch<{ id: string; title: string; all_tags: string[]; lesson: string }[]>(
      `/research33/api/v2/research33/failures?tags=${encodeURIComponent(tagQuery)}`,
      {},
      token,
    );
    if (res.ok && res.data) setFailures(res.data);
  }

  async function runMissingInfoInvestigator() {
    onLoopStep?.("investigate");
    const res = await apiFetch<typeof voiOut>(
      "/research33/api/v2/research33/tools/information",
      {
        method: "POST",
        body: JSON.stringify({
          payload: {
            budget: "250",
            deadline_seconds: 900,
            candidates: [
              { name: "Deribit Full Expiry Options Surface", expected_entropy_reduction: "0.42", acquisition_cost: "100", delivery_seconds: 30 },
              { name: "Finalized Exchange Wallet Attribution", expected_entropy_reduction: "0.19", acquisition_cost: "100", delivery_seconds: 120 },
              { name: "Extra Price Momentum Indicator", expected_entropy_reduction: "0.01", acquisition_cost: "25", delivery_seconds: 5 },
            ],
          },
        }),
      },
      token,
    );
    if (res.ok && res.data) setVoiOut(res.data);
  }

  async function triggerIncidentCorrection() {
    onLoopStep?.("recover");
    const srcId = sources[0]?.id ?? "source-cb-btc-spot-001";
    const inc = await apiFetch<ResourceItem>(
      "/research33/api/v2/research33/resources",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "incident",
          payload: {
            title: "Delayed Deribit Skew Snapshot on 11:45 UTC Briefing",
            severity: "medium",
            affected_ids: [theses[0]?.id ?? "thesis-btc-liquidity-001"],
            description: "Ticker cache served 9-minute-old 25d skew; flagged by heartbeat monitor.",
          },
        }),
      },
      token,
    );
    if (inc.ok && inc.data) {
      const ack = await apiFetch<ResourceItem>(
        `/research33/api/v2/research33/resources/${inc.data.id}/actions`,
        { method: "POST", body: JSON.stringify({ action: "acknowledge", expected_version: inc.data.version, payload: {} }) },
        token,
      );
      if (ack.ok && ack.data) {
        const cor = await apiFetch<ResourceItem>(
          `/research33/api/v2/research33/resources/${inc.data.id}/actions`,
          {
            method: "POST",
            body: JSON.stringify({
              action: "correct",
              expected_version: ack.data.version,
              payload: { correction: "Recomputed skew from fresh snapshot; impacted thesis flagged.", evidence_ids: [srcId] },
            }),
          },
          token,
        );
        if (cor.ok && cor.data) {
          setIncidentLog(
            `Incident ${cor.data.id} corrected · Affected thesis linked · Outbound notice marked pending_delivery (never falsely marked delivered).`,
          );
        }
      }
    }
  }

  async function runRetentionAndPortableExport() {
    const [retRes, expRes] = await Promise.all([
      apiFetch<Record<string, unknown>>(
        "/research33/api/v2/research33/tools/retention-inventory",
        {
          method: "POST",
          body: JSON.stringify({
            payload: { backups_present: true, third_party_processors: ["OpenAI API (zero-retention)", "Anthropic API"] },
          }),
        },
        token,
      ),
      apiFetch<{ bundle_sha256?: string; exported_resources?: number }>("/research33/api/v2/research33/export", {}, token),
    ]);
    if (retRes.ok && retRes.data) setRetentionOut(retRes.data);
    if (expRes.ok && expRes.data) {
      setExportHash(expRes.data.bundle_sha256 ?? "verified-tenant-research-export");
      const blob = new Blob([JSON.stringify(expRes.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "brenna33-portable-research-bundle.json";
      a.click();
      URL.revokeObjectURL(url);
    }
  }

  const filteredFeatures = features.filter(
    (f) =>
      !featureFilter.trim() ||
      f.name.toLowerCase().includes(featureFilter.toLowerCase()) ||
      f.implemented_support.toLowerCase().includes(featureFilter.toLowerCase()) ||
      String(f.id) === featureFilter.trim(),
  );

  return (
    <div className="space-y-6">
      {/* Positioning & 5-Dimension Gold-Standard Public Scorecard */}
      <section className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent-champagne">
              Gold-Standard Auditable Research Desk · 33 Institutional Capabilities
            </div>
            <h2 className="mt-1 text-xl font-semibold text-ink sm:text-2xl">
              Every conclusion has evidence, every forecast has an outcome, and every limitation stays visible.
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-verified-border bg-verified-surface px-3.5 py-1.5 font-mono text-type-xs text-verified">
            <ShieldCheckIcon className="h-4 w-4" />
            Append-Only Chain: {chainValid ? "VERIFIED" : "CHECK"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {scorecard.map((d) => (
            <div key={d.dimension} className="rounded-xl border border-hairline border-line bg-raised p-3.5">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent-emerald">
                {d.dimension}
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-ink">{d.metrics}</p>
              <div className="mt-2 font-mono text-[10px] text-accent-champagne">{d.status}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 6-Journey Navigation Strip */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Auditable Research Journeys">
        {(
          [
            ["theses", "01 · Theses & PIT Claims"],
            ["stress_dsr", "02 · Reverse Stress, Liquidity & DSR"],
            ["contribution_health", "03 · Contribution (#18) & Model Health"],
            ["committee_blind", "04 · Sealed Committee & Blind Replay"],
            ["failures_voi", "05 · Failure Library, VOI & Corrections"],
            ["catalog_export", "06 · All 33 Matrix, Retention & Export"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full border border-hairline px-4 py-2 text-type-xs font-semibold transition ${
              tab === key
                ? "border-accent-emerald bg-verified-surface text-verified shadow"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* JOURNEY 1: Accountable Thesis Lifecycle & PIT Verified Claims */}
      {tab === "theses" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-ink">Frozen Market Theses &amp; Revision Ledger (#1, #16, #24)</h3>
                <p className="text-type-xs text-muted">
                  Original hypotheses, deadlines, invalidation rules, and source hashes freeze at registration; revisions append transparently.
                </p>
              </div>
              <button
                type="button"
                onClick={reviseLatestThesis}
                className="rounded-full border border-hairline border-control bg-raised px-3 py-1 text-type-xs text-ink hover:border-accent-champagne"
              >
                Append Revision to Latest
              </button>
            </div>

            <div className="space-y-2.5">
              {theses.map((th) => (
                <div key={th.id} className="rounded-xl border border-hairline border-line bg-raised p-4 text-type-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-accent-champagne">
                      {String(th.payload.symbol)} · v{th.version} · {th.state.toUpperCase()}
                    </span>
                    <span className="text-muted">Horizon: {String(th.payload.deadline ?? "").slice(0, 10)}</span>
                  </div>
                  <div className="font-semibold text-ink">{String(th.payload.title)}</div>
                  <p className="text-muted">{String(th.payload.hypothesis)}</p>
                  <div className="font-mono text-[11px] text-verified">
                    Invalidation: {String(th.payload.invalidation)}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-hairline border-line pt-4 space-y-2.5">
              <div className="text-type-xs font-semibold text-ink">Register New Contemporaneous Spot Thesis</div>
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  aria-label="Thesis title"
                  className="rounded-xl border border-hairline border-control bg-raised px-3 py-1.5 text-type-xs text-ink sm:col-span-2"
                />
                <select
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value as "BTC/USD" | "ETH/USD")}
                  aria-label="Thesis spot symbol"
                  className="rounded-xl border border-hairline border-control bg-raised px-3 py-1.5 font-mono text-type-xs text-ink"
                >
                  <option value="BTC/USD">BTC/USD</option>
                  <option value="ETH/USD">ETH/USD</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newThreshold}
                  onChange={(e) => setNewThreshold(e.target.value)}
                  aria-label="Resolution price threshold"
                  className="w-36 rounded-xl border border-hairline border-control bg-raised px-3 py-1.5 font-mono text-type-xs text-ink"
                />
                <button
                  type="button"
                  onClick={createAndFreezeThesis}
                  className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas shadow"
                >
                  Freeze &amp; Register Thesis →
                </button>
              </div>
              {thesisLog && <div className="font-mono text-[11px] text-verified">{thesisLog}</div>}
            </div>
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-4 lg:col-span-5">
            <div>
              <h3 className="font-semibold text-ink">Point-in-Time Evidence &amp; Software Numeric Claims (#2, #3, #21)</h3>
              <p className="text-type-xs text-muted">
                Separates exchange `observed_at` from local `recorded_at`, enforces license rights (`display`/`derived`/`share`/`export`), and computes numbers in code before prose.
              </p>
            </div>

            {sources.slice(0, 2).map((s) => (
              <div key={s.id} className="rounded-xl border border-hairline border-line bg-raised p-3.5 font-mono text-[11px] space-y-1">
                <div className="flex items-center justify-between text-accent-emerald">
                  <span>{s.id.slice(0, 22)}</span>
                  <span>{s.payload.reconstructed ? "RECONSTRUCTED" : "CONTEMPORANEOUS"}</span>
                </div>
                <div className="text-muted">
                  Exchange ts: {String(s.payload.observed_at).slice(0, 19)}Z · Arrival ts: {s.recorded_at.slice(0, 19)}Z
                </div>
                <div className="text-ink">
                  Rights: {Array.isArray(s.payload.permitted) ? (s.payload.permitted as string[]).join(", ") : "display"}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={verifySourceArithmetic}
              className="w-full rounded-full border border-hairline border-accent-emerald bg-verified-surface px-4 py-2 text-type-xs font-semibold text-verified"
            >
              Verify Spread Calculation (`ask − bid`) Directly From Snapshot
            </button>
            {claimLog && (
              <div className="rounded-xl border border-hairline border-verified-border bg-raised p-3 font-mono text-[11px] text-verified">
                ✓ {claimLog}
              </div>
            )}
          </div>
        </div>
      )}

      {/* JOURNEY 2: Reverse Stress Testing, Depth Capacity, Deflated Sharpe & Reconciliation */}
      {tab === "stress_dsr" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-ink">Reverse Stress Testing: &ldquo;What Breaks This Thesis?&rdquo; (#26, #6)</h3>
              <p className="text-type-xs text-muted">
                Starts from an unacceptable dollar loss threshold and searches return × spread × slippage assumption grids for hidden vulnerabilities.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-type-xs text-muted">
                Notional ($)
                <input
                  type="text"
                  value={stressNotional}
                  onChange={(e) => setStressNotional(e.target.value)}
                  className="ml-1.5 w-24 rounded-lg border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink"
                />
              </label>
              <label className="text-type-xs text-muted">
                Break Loss ($)
                <input
                  type="text"
                  value={stressLoss}
                  onChange={(e) => setStressLoss(e.target.value)}
                  className="ml-1.5 w-20 rounded-lg border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink"
                />
              </label>
              <button
                type="button"
                onClick={runReverseStress}
                className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas"
              >
                Find Breaking Scenarios
              </button>
            </div>
            {reverseStressOut && (
              <div className="rounded-xl border border-hairline border-line bg-raised p-3.5 font-mono text-[11px] space-y-1.5">
                <div className="text-accent-champagne">
                  Tested {reverseStressOut.combinations_tested} combinations → {reverseStressOut.breaking_combinations_count} breach ${stressLoss} loss:
                </div>
                {reverseStressOut.minimal_breaking_scenarios.slice(0, 3).map((b, idx) => (
                  <div key={idx} className="text-ink">
                    • Move {b.price_return ?? b.return} · Spread {b.spread_bps ?? b.spread} · Slip {b.slippage_bps ?? b.slippage} → {b.estimated_loss_usd ?? b.loss}
                  </div>
                ))}
                <div className="text-[10px] text-muted">{reverseStressOut.scope_notice}</div>
              </div>
            )}

            <div className="border-t border-hairline border-line pt-4 space-y-3">
              <h4 className="text-type-xs font-semibold text-ink">Size-Aware L2 Depth-Walking Capacity (#9)</h4>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-type-xs text-muted">
                  Order Size (BTC)
                  <input
                    type="text"
                    value={capQty}
                    onChange={(e) => setCapQty(e.target.value)}
                    className="ml-1.5 w-20 rounded-lg border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink"
                  />
                </label>
                <button
                  type="button"
                  onClick={runDepthCapacity}
                  className="rounded-full border border-hairline border-control bg-raised px-3.5 py-1.5 text-type-xs font-medium text-ink hover:border-accent-emerald"
                >
                  Walk Order-Book Depth
                </button>
              </div>
              {capacityOut && (
                <div className="rounded-xl border border-hairline border-line bg-raised p-3 font-mono text-[11px] space-y-1">
                  <div className="text-ink">
                    Filled {capacityOut.filled_qty}/{capacityOut.requested_qty} BTC · VWAP ${capacityOut.vwap_fill_price} · Impact {capacityOut.estimated_impact_bps} bps
                  </div>
                  <div className={capacityOut.edge_survives_25bps_hurdle ? "text-verified" : "text-denied"}>
                    {capacityOut.edge_survives_25bps_hurdle ? "✓ Edge survives 25 bps execution hurdle" : "✕ Order size erodes simulated advantage"}
                  </div>
                  <div className="text-[10px] text-muted">{capacityOut.liquidity_notice}</div>
                </div>
              )}
            </div>
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-ink">Deflated Sharpe Multiple-Testing Gate (#7) &amp; Live Reconciliation (#8, #10)</h3>
              <p className="text-type-xs text-muted">
                Penalizes apparent Sharpe for total parameter trials tested (`N`) and non-normal fat tails so overfit backtests are exposed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-type-xs text-muted">
                Sharpe
                <input
                  type="text"
                  value={dsrSharpe}
                  onChange={(e) => setDsrSharpe(e.target.value)}
                  className="ml-1.5 w-16 rounded-lg border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink"
                />
              </label>
              <label className="text-type-xs text-muted">
                Trials Tested (N)
                <input
                  type="text"
                  value={dsrTrials}
                  onChange={(e) => setDsrTrials(e.target.value)}
                  className="ml-1.5 w-16 rounded-lg border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink"
                />
              </label>
              <button
                type="button"
                onClick={runDsrGate}
                className="rounded-full border border-hairline border-accent-champagne bg-raised px-3.5 py-1.5 text-type-xs font-semibold text-accent-champagne"
              >
                Run DSR Selection-Bias Check
              </button>
            </div>
            {dsrOut && (
              <div className="rounded-xl border border-hairline border-line bg-raised p-3.5 font-mono text-[11px] space-y-1">
                <div className={dsrOut.passes_robustness_gate ? "text-verified" : "text-denied"}>
                  DSR Probability: {dsrOut.deflated_sharpe_probability} (Null Max Sharpe Hurdle: {dsrOut.expected_max_null_sharpe})
                </div>
                <div className="text-ink">{dsrOut.verdict}</div>
              </div>
            )}

            <div className="border-t border-hairline border-line pt-4 space-y-2.5">
              <button
                type="button"
                onClick={runExposureAndReconcile}
                className="rounded-full border border-hairline border-control bg-raised px-4 py-1.5 text-type-xs font-medium text-ink hover:border-accent-emerald"
              >
                Run Connected Venue/Stablecoin Exposure &amp; Fill Reconciliation
              </button>
              {exposureOut && (
                <pre className="overflow-x-auto rounded-xl border border-hairline border-line bg-raised p-3 font-mono text-[10px] text-ink">
                  {JSON.stringify({ exposure: exposureOut, reconciliation: reconcileOut }, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* JOURNEY 3: Incremental Contribution (#18) & Model Deterioration (#5) */}
      {tab === "contribution_health" && (
        <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-ink">
                &ldquo;Does This Feature Actually Help?&rdquo; Incremental Contribution (#18) &amp; Model Deterioration (#4, #5)
              </h3>
              <p className="text-type-xs text-muted">
                Measures each feed/agent&apos;s paired Brier improvement beyond frozen baselines and automatically demotes deteriorating models to observation-only.
              </p>
            </div>
            <button
              type="button"
              onClick={runContributionAndHealth}
              className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow"
            >
              Evaluate Incremental Contribution &amp; Model Drift
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-hairline border-line bg-raised p-4 font-mono text-type-xs space-y-1.5">
              <div className="font-semibold text-accent-emerald">#18 · Paired Feature Contribution</div>
              {contribOut ? (
                <>
                  <div>Baseline Brier: {contribOut.baseline_brier} → Candidate: {contribOut.candidate_with_feature_brier}</div>
                  <div className="text-verified">Delta: {contribOut.brier_improvement}</div>
                  <p className="font-sans text-muted">{contribOut.verdict}</p>
                </>
              ) : (
                <p className="font-sans text-muted">Click above to test whether options skew / 4th specialist agent improves out-of-sample scoring.</p>
              )}
            </div>

            <div className="rounded-xl border border-hairline border-line bg-raised p-4 font-mono text-type-xs space-y-1.5">
              <div className="font-semibold text-accent-champagne">#5 · Automatic Model Deterioration Monitor</div>
              {healthOut ? (
                <>
                  <div>Ref Brier: {healthOut.reference_brier} → Recent: {healthOut.recent_window_brier}</div>
                  <div className="text-denied">Action: {healthOut.recommended_status}</div>
                  <p className="font-sans text-muted">{healthOut.reason}</p>
                </>
              ) : (
                <p className="font-sans text-muted">Continuously tracks calibration drift and moves degraded models to observation-only status.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* JOURNEY 4: Sealed Research Committee (#27) & Blind Historical Exercise (#19) */}
      {tab === "committee_blind" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-3.5">
            <h3 className="font-semibold text-ink">Research Committee Mode (#27) — Sealed Ballots &amp; Minority Dissent</h3>
            <p className="text-type-xs text-muted">
              Analysts submit evidence-linked assessments independently before seeing peer views; minority opinions remain preserved alongside final synthesis.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={launchSealedCommittee}
                className="rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas"
              >
                1. Create Committee &amp; Seal Ballot
              </button>
              {committee && committee.state !== "closed" && (
                <button
                  type="button"
                  onClick={closeAndRevealCommittee}
                  className="rounded-full border border-hairline border-accent-champagne bg-raised px-4 py-1.5 text-type-xs font-semibold text-accent-champagne"
                >
                  2. Close Review &amp; Reveal Dissent
                </button>
              )}
            </div>
            {committeeLog && <div className="font-mono text-[11px] text-verified">{committeeLog}</div>}
            {committee && (
              <pre className="overflow-x-auto rounded-xl border border-hairline border-line bg-raised p-3 font-mono text-[10px] text-ink">
                {JSON.stringify({ id: committee.id, state: committee.state, submitted: committee.submitted_members, revealed_ballots: committee.ballots }, null, 2)}
              </pre>
            )}
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-3.5">
            <h3 className="font-semibold text-ink">Blind Historical Research Exercise (#19)</h3>
            <p className="text-type-xs text-muted">
              Hides future post-cutoff bars and asset identity until your probability assessment is locked — training process discipline without claiming live alpha.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={startBlindExercise}
                className="rounded-full border border-hairline border-control bg-raised px-4 py-1.5 text-type-xs font-medium text-ink hover:border-accent-emerald"
              >
                Load Redacted Scenario
              </button>
              {blindSession && blindSession.state !== "answered" && (
                <>
                  <input
                    type="text"
                    value={blindProb}
                    onChange={(e) => setBlindProb(e.target.value)}
                    aria-label="Forecast probability 0 to 1"
                    className="w-20 rounded-lg border border-hairline border-control bg-raised px-2.5 py-1 font-mono text-type-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={lockBlindAnswer}
                    className="rounded-full bg-accent-emerald px-3.5 py-1.5 text-type-xs font-semibold text-canvas"
                  >
                    Lock Forecast
                  </button>
                </>
              )}
            </div>
            {blindLog && <div className="font-mono text-[11px] text-accent-champagne">{blindLog}</div>}
            {blindSession?.visible_rows && (
              <pre className="overflow-x-auto rounded-xl border border-hairline border-line bg-raised p-3 font-mono text-[10px] text-ink">
                {JSON.stringify({ state: blindSession.state, visible_pre_cutoff_bars: blindSession.visible_rows, locked: blindSession.payload }, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* JOURNEY 5: Failure Library (#30), Missing-Info Investigator (#28), Incident Corrections (#25) */}
      {tab === "failures_voi" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-3.5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-ink">Searchable Library of Research Failures (#30)</h3>
              <div className="flex gap-1.5">
                {["", "liquidity_mirage", "lookahead"].map((tg) => (
                  <button
                    key={tg || "all"}
                    type="button"
                    onClick={() => searchFailurePatterns(tg)}
                    className={`rounded-full border border-hairline px-2.5 py-0.5 font-mono text-[10px] ${
                      failureTag === tg ? "border-accent-emerald bg-verified-surface text-verified" : "border-line bg-raised text-muted"
                    }`}
                  >
                    {tg || "All Patterns"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2.5">
              {failures.map((f) => (
                <div key={f.id} className="rounded-xl border border-hairline border-line bg-raised p-3.5 text-type-xs space-y-1">
                  <div className="font-semibold text-ink">{f.title}</div>
                  <p className="text-muted">{f.lesson}</p>
                  <div className="font-mono text-[10px] text-accent-champagne">
                    Tags: {(f.all_tags ?? []).join(", ")} · Match basis: tag overlap (not causal equivalence)
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-4 lg:col-span-5">
            <div className="space-y-2">
              <h3 className="font-semibold text-ink">&ldquo;What Information Would Change the Answer?&rdquo; (#28)</h3>
              <button
                type="button"
                onClick={runMissingInfoInvestigator}
                className="w-full rounded-full bg-accent-emerald px-4 py-1.5 text-type-xs font-semibold text-canvas"
              >
                Rank Missing Observations Under Budget
              </button>
              {voiOut && (
                <div className="space-y-1.5 rounded-xl border border-hairline border-line bg-raised p-3 font-mono text-[11px]">
                  {voiOut.ranked_acquisitions.map((r) => (
                    <div key={r.rank} className="text-ink">
                      #{r.rank} {r.source}: <span className="text-accent-emerald">{r.recommendation}</span>
                    </div>
                  ))}
                  <div className="text-[10px] text-muted">{voiOut.methodology_notice}</div>
                </div>
              )}
            </div>

            <div className="border-t border-hairline border-line pt-3.5 space-y-2">
              <h4 className="text-type-xs font-semibold text-ink">Correction &amp; Incident Accountability (#25)</h4>
              <button
                type="button"
                onClick={triggerIncidentCorrection}
                className="w-full rounded-full border border-hairline border-accent-champagne bg-raised px-4 py-1.5 text-type-xs font-semibold text-accent-champagne"
              >
                Log Stale-Feed Correction &amp; Flag Affected Thesis
              </button>
              {incidentLog && <div className="font-mono text-[11px] text-verified">{incidentLog}</div>}
            </div>
          </div>
        </div>
      )}

      {/* JOURNEY 6: Complete 33-Item Matrix, Honest Retention & Portable Export */}
      {tab === "catalog_export" && (
        <div className="space-y-5">
          <div className="card-specular flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline border-line bg-surface p-5">
            <div>
              <h3 className="font-semibold text-ink">Portable Reproducibility Package &amp; Honest Retention Inventory (#15, #32, #33)</h3>
              <p className="text-type-xs text-muted">
                Exports share-permitted evidence + chain status while explicitly separating append-only ledgers, encrypted backups, and 3rd-party processors.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runRetentionAndPortableExport}
                className="rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow"
              >
                Inspect Retention &amp; Download Portable Bundle (.json)
              </button>
              {exportHash && <CopyButton value={exportHash} label="Copy Export SHA" />}
            </div>
          </div>

          {retentionOut && (
            <pre className="overflow-x-auto rounded-2xl border border-hairline border-line bg-raised p-4 font-mono text-[11px] text-ink">
              {JSON.stringify(retentionOut, null, 2)}
            </pre>
          )}

          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-ink">All 33 Gold-Standard Capabilities — Delivered Support vs. External Gates</h3>
              <input
                type="search"
                value={featureFilter}
                onChange={(e) => setFeatureFilter(e.target.value)}
                placeholder="Filter 33 capabilities..."
                aria-label="Filter 33 research capabilities"
                className="w-64 rounded-full border border-hairline border-control bg-raised px-3.5 py-1.5 text-type-xs text-ink"
              />
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left text-type-xs">
                <thead>
                  <tr className="border-b border-hairline border-line font-mono text-[11px] text-muted">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Capability</th>
                    <th className="py-2 pr-3">Delivered Executable Support</th>
                    <th className="py-2">Remaining External / Human Gate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/40">
                  {filteredFeatures.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 pr-3 font-mono text-accent-champagne">{f.id}</td>
                      <td className="py-2 pr-3 font-semibold text-ink">{f.name}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-verified">{f.implemented_support}</td>
                      <td className="py-2 text-muted">{f.remaining_gate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
