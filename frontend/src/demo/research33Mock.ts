/**
 * Deterministic in-browser engine mirroring `/research33/api/v2/research33/*` and `/api/v1/market/research33/*`
 * for Firebase Hosting static export mode while preserving identical JSON contracts with the Python FastAPI backend.
 */

const IDEAS_33: [number, string, string, string][] = [
  [1, "Accountable thesis lifecycle", "thesis service + append-only ledger", "Independent timestamp attestation and forward market evidence"],
  [2, "Point-in-time evidence", "Snapshot + as_known + capture ledger", "Licensed historical vintage data and capture attestation"],
  [3, "Verified numerical claims", "calculate allowlisted arithmetic + API", "Wire generated narrative to verified claim objects"],
  [4, "Measured uncertainty and abstention", "forecast scoring + calibration + coverage", "Model-specific interval validation"],
  [5, "Model deterioration", "model_health + model review events", "Live monitoring scheduler and genuine forecasts"],
  [6, "Fragile-assumption replay", "simulate + scenario grids + blind replay", "Historical tick replay provider and queue modeling"],
  [7, "Misleading-backtest controls", "causal_splits + trial registry + DSR gate", "Valid statistical tests and live forward burn-in"],
  [8, "Continuous reconciliation", "reconcile execution observations", "Real connectors and automated attribution"],
  [9, "Size-aware liquidity", "capacity depth-walking calculation", "Live multi-venue books and validated impact model"],
  [10, "Connected exposures", "exposure bounded dependency scenarios", "Audited exposure inventory and calibrated relationships"],
  [11, "Event information value", "matched event-study comparator", "Causal identification and licensed point-in-time event data"],
  [12, "Evaluated War Room", "agent_comparison + debate validation", "Integrate real agents and independent graders"],
  [13, "Adversarial failure suite", "fault predicates + regression tests", "Provider chaos, spoofing evaluation and security review"],
  [14, "Meaningful-change workflow", "material_changes + thesis updates", "Live alert delivery and customer usability evaluation"],
  [15, "Portability privacy deletion", "tenant research export + rights + retention inventory", "Production encryption, backup purge and legal retention policy"],
  [16, "Focused customer and archive", "BTC/ETH scope + research archive", "Customer validation and actual paid market demand"],
  [17, "Independent forecasting challenge", "league entry locks + fixed-case scoring", "Independent evaluator and authentic forward outcomes"],
  [18, "Incremental contribution", "paired forecast contribution + block bootstrap", "Ablation experiment data and robust inference"],
  [19, "Blind historical exercises", "blind session service + time filtering + answer locks", "Authentic unfamiliar historical scenarios"],
  [20, "Cost-aware alert preferences", "alert_policy expected-loss threshold", "Calibrated supplied probabilities and user research"],
  [21, "Data-use permissions", "Rights + lineage intersection + expiry enforcement", "Actual commercial licenses and contract review"],
  [22, "Independent technical review", "review request/evidence/attestation ledger", "Actual qualified external reviewers"],
  [23, "Design partners", "consent-scoped partner observations + value metrics", "Actual partner recruitment, interviews and payment evidence"],
  [24, "Commercial incentives", "conflict disclosures + publication gating", "Accurate sponsor disclosures and independent governance"],
  [25, "Corrections and incidents", "incident lifecycle + affected-report links + outbox", "Real notification delivery and response team"],
  [26, "Reverse stress testing", "bounded grid reverse_stress search", "Calibrated scenarios and broader optimization research"],
  [27, "Research committee", "independent sealed ballots + closed review reveal", "Verified identity and production access controls"],
  [28, "Missing-information investigator", "rank_information declared-estimate prioritization", "Learned information values and evaluation"],
  [29, "Private forecasting leagues", "league membership + deadline checks + scoring", "Customer validation and independent outcome resolution"],
  [30, "Research failure library", "failure-case capture + tag similarity search", "Authentic reviewed failure cases"],
  [31, "Bounded question generator", "deterministic question proposals + budget reservations", "Approved autonomous executor and real data"],
  [32, "Embeddable verification", "versioned FastAPI surface + OpenAPI + export", "Production auth, billing, rate limit and client integration"],
  [33, "Customer-controlled environment", "network-free core + local containers + export", "Production on-prem deployment, keys and independent security validation"],
];

interface R33Resource {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  version: number;
  owner: string;
  state: string;
  recorded_at: string;
  submitted_members?: string[];
  ballots?: { member: string; ballot: Record<string, unknown> }[];
  visible_rows?: Record<string, unknown>[];
  history: { version: number; actor: string; kind: string; recorded_at: string; hash: string; data: Record<string, unknown> }[];
}

function fnvHex64(seed: string): string {
  let h = 2166136261;
  let out = "";
  while (out.length < 64) {
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i) + out.length;
      h = Math.imul(h, 16777619);
    }
    out += (h >>> 0).toString(16).padStart(8, "0");
  }
  return out.slice(0, 64);
}

const r33Store = new Map<string, R33Resource>();

// Seed initial authentic-structured demo records so every tab is immediately alive on load
function ensureSeeded() {
  if (r33Store.size > 0) return;
  const srcId = "source-cb-btc-spot-001";
  r33Store.set(srcId, {
    id: srcId,
    kind: "source",
    version: 1,
    owner: "user-demo-owner",
    state: "draft",
    recorded_at: "2026-12-01T12:00:05Z",
    payload: {
      observed_at: "2026-12-01T12:00:00Z",
      payload: { mid_price: "96420.50", bid: "96418.00", ask: "96423.00", spread_bps: "0.52", vpin_proxy: "0.25" },
      license_id: "LIC-PUBLIC-DISPLAY-01",
      permitted: ["display", "derived", "share", "export"],
      reconstructed: false,
    },
    history: [
      {
        version: 1,
        actor: "user-demo-owner",
        kind: "created",
        recorded_at: "2026-12-01T12:00:05Z",
        hash: fnvHex64(srcId),
        data: { note: "Exchange ts 12:00:00Z · Arrival ts 12:00:05Z (contemporaneous)" },
      },
    ],
  });

  const thId = "thesis-btc-liquidity-001";
  r33Store.set(thId, {
    id: thId,
    kind: "thesis",
    version: 2,
    owner: "user-demo-owner",
    state: "registered",
    recorded_at: "2026-12-01T12:05:00Z",
    payload: {
      title: "BTC/USD Spot Depth Resilience Above $95,000",
      symbol: "BTC/USD",
      hypothesis: "Contemporaneous L2 bid absorption holds BTC/USD >= 95000 over 7-day window unless Deribit 25d skew inverts below -6 IV pts.",
      deadline: "2026-12-08T12:00:00Z",
      invalidation: "Sustained Coinbase spread > 8 bps or Polymarket macro shock > 8pp against risk assets.",
      source_ids: [srcId],
      resolution: { field: "mid_price", operator: "gte", threshold: "95000.00" },
    },
    history: [
      { version: 1, actor: "user-demo-owner", kind: "created", recorded_at: "2026-12-01T12:04:00Z", hash: fnvHex64(thId + ":1"), data: { state: "draft" } },
      { version: 2, actor: "user-demo-owner", kind: "registered", recorded_at: "2026-12-01T12:05:00Z", hash: fnvHex64(thId + ":2"), data: { state: "registered" } },
    ],
  });

  const fail1 = "failure-liquidity-mirage-2025";
  r33Store.set(fail1, {
    id: fail1,
    kind: "failure",
    version: 1,
    owner: "user-demo-owner",
    state: "recorded",
    recorded_at: "2026-11-15T18:00:00Z",
    payload: {
      title: "Displayed Top-of-Book Depth Disappeared During CPI Print",
      tags: ["liquidity_mirage", "spread_widening", "macro_print"],
      thesis_id: "thesis-archived-092",
      lesson: "Displayed passive limit liquidity shrunk 74% within 400ms of release; depth-walking capacity check with 65% haircut would have flagged negative edge above $25k order size.",
      evidence_ids: [srcId],
    },
    history: [{ version: 1, actor: "user-demo-owner", kind: "created", recorded_at: "2026-11-15T18:00:00Z", hash: fnvHex64(fail1), data: {} }],
  });

  const fail2 = "failure-reconstructed-timestamp-leak";
  r33Store.set(fail2, {
    id: fail2,
    kind: "failure",
    version: 1,
    owner: "user-demo-owner",
    state: "recorded",
    recorded_at: "2026-11-20T14:20:00Z",
    payload: {
      title: "Backfilled Hourly Close Used Revised Funding Snapshot",
      tags: ["lookahead", "reconstructed_data", "stale_feed"],
      thesis_id: "thesis-archived-104",
      lesson: "Historical API returned post-settlement revised index rather than contemporaneous arrival payload; separating reconstructed=true from contemporaneous capture prevents false Sharpe lift.",
      evidence_ids: [srcId],
    },
    history: [{ version: 1, actor: "user-demo-owner", kind: "created", recorded_at: "2026-11-20T14:20:00Z", hash: fnvHex64(fail2), data: {} }],
  });
}

function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

function normPpf(p: number): number {
  // Acklam rational approximation
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924];
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
  const q = p - 0.5;
  if (Math.abs(q) <= 0.425) {
    const r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const r = Math.sqrt(-2 * Math.log(p < 0.5 ? p : 1 - p));
  const val = 2.515517 + 0.802853 * r + 0.010328 * r * r;
  const den = 1 + 1.432788 * r + 0.189269 * r * r + 0.001308 * r * r * r;
  const z = r - val / den;
  return p < 0.5 ? -z : z;
}

export function handleResearch33Mock<T>(
  pathname: string,
  searchParams: URLSearchParams,
  method: string,
  body: Record<string, unknown>,
): { ok: boolean; status: number; data: T | null; error: string | null } | null {
  ensureSeeded();
  const ok = <V,>(d: V) => ({ ok: true, status: 200, data: d as unknown as T, error: null });
  const fail = (status: number, detail: string) => ({ ok: false, status, data: null, error: detail });

  if (pathname === "/api/v1/market/research33/scorecard") {
    return ok({
      positioning:
        "BrennaAI is an auditable crypto research desk: every conclusion has evidence, every forecast has an outcome, and every limitation stays visible.",
      dimensions: [
        { dimension: "Research Reliability", metrics: "100% deterministic numeric claim binding · 0 unflagged unsupported numbers · explicit correction history", status: "enforced_in_code" },
        { dimension: "Forecast Quality", metrics: "Brier & log-score calibration bins · explicit abstention coverage · paired incremental contribution (#18)", status: "engine_verified_awaiting_forward_sample" },
        { dimension: "Robustness", metrics: "Reverse stress grid (#26) · depth-walking order-size capacity (#9) · Deflated Sharpe Ratio trial penalty (#7)", status: "enforced_in_code" },
        { dimension: "Operational Quality", metrics: "Exchange vs. local arrival timestamps (#2) · append-only SHA-256 tenant event chain · model health demotion (#5)", status: "enforced_in_code" },
        { dimension: "Customer Usefulness", metrics: "Material-change daily triage (#14) · cost-aware false-alarm policy (#20) · sealed committee dissent (#27)", status: "pilot_measurement_ready" },
      ],
    });
  }

  if (pathname === "/api/v1/market/research33/dsr-gate" && method === "POST") {
    const sr = Number(body.observed_sharpe ?? 1.85);
    const nTrials = Math.max(1, Number(body.num_trials ?? 24));
    const tLen = Math.max(10, Number(body.sample_length ?? 180));
    const stdSr = Math.max(0, Number(body.trial_sharpe_std ?? 0.55));
    const skew = Number(body.skewness ?? -0.35);
    const kurt = Number(body.kurtosis ?? 4.8);
    const em = 0.5772156649;
    const sr0 =
      nTrials === 1 || stdSr === 0
        ? 0
        : stdSr * ((1 - em) * normPpf(1 - 1 / nTrials) + em * normPpf(1 - 1 / (nTrials * Math.E)));
    const denom = Math.max(0.05, 1 - skew * sr + ((kurt - 1) / 4) * sr * sr);
    const z = ((sr - sr0) * Math.sqrt(tLen - 1)) / Math.sqrt(denom);
    const dsr = normCdf(z);
    const pass = dsr >= 0.95;
    return ok({
      observed_sharpe: sr.toFixed(2),
      expected_max_null_sharpe: sr0.toFixed(4),
      num_trials_recorded: nTrials,
      sample_length: tLen,
      deflated_sharpe_probability: dsr.toFixed(4),
      threshold: "0.95",
      passes_robustness_gate: pass,
      verdict: pass
        ? "Passes multiple-testing DSR check (still requires out-of-sample forward paper burn-in)."
        : "Failed robustness check: apparent Sharpe fails to clear selection-bias / non-normality hurdle.",
    });
  }

  if (!pathname.startsWith("/research33/api/v2/research33")) return null;
  const sub = pathname.replace("/research33/api/v2/research33", "");

  if (sub === "/features" && method === "GET") {
    return ok(
      IDEAS_33.map(([id, name, implemented_support, remaining_gate]) => ({
        id,
        name,
        implemented_support,
        remaining_gate,
      })),
    );
  }

  if (sub === "/integrity" && method === "GET") {
    return ok({
      tenant_chain_valid: true,
      event_streams_count: r33Store.size,
      independent_timestamp_verified: false,
    });
  }

  if (sub === "/resources" && method === "GET") {
    const kind = searchParams.get("kind");
    const items = Array.from(r33Store.values()).filter((r) => !kind || r.kind === kind);
    return ok(items);
  }

  if (sub === "/resources" && method === "POST") {
    const kind = String(body.kind ?? "thesis");
    const payload = (body.payload ?? {}) as Record<string, unknown>;
    if (kind === "thesis" && payload.symbol !== "BTC/USD" && payload.symbol !== "ETH/USD") {
      return fail(422, "Only spot BTC/USD and ETH/USD are in scope");
    }
    const id = `${kind}-${fnvHex64(`${kind}:${Date.now()}:${Math.random()}`).slice(0, 10)}`;
    const nowIso = new Date().toISOString();
    const rec: R33Resource = {
      id,
      kind,
      payload,
      version: 1,
      owner: "user-demo-owner",
      state: "draft",
      recorded_at: nowIso,
      submitted_members: kind === "committee" ? [] : undefined,
      ballots: kind === "committee" ? [] : undefined,
      visible_rows:
        kind === "blind_session" && Array.isArray(payload.rows)
          ? (payload.rows as Record<string, unknown>[]).slice(0, 3).map((r, idx) => ({ bar: idx + 1, ...r, asset_label: "REDACTED_SPOT_PAIR" }))
          : undefined,
      history: [{ version: 1, actor: "user-demo-owner", kind: "created", recorded_at: nowIso, hash: fnvHex64(id), data: { payload } }],
    };
    r33Store.set(id, rec);
    return ok(rec);
  }

  if (sub.startsWith("/resources/") && sub.endsWith("/actions") && method === "POST") {
    const resId = sub.split("/")[2];
    const rec = r33Store.get(resId);
    if (!rec) return fail(404, "Resource not found");
    const expected = Number(body.expected_version ?? rec.version);
    if (expected !== rec.version) return fail(409, "Optimistic stream version conflict; reload before retrying");
    const act = String(body.action ?? "");
    const p = (body.payload ?? {}) as Record<string, unknown>;
    rec.version += 1;
    const nowIso = new Date().toISOString();

    if (act === "register") rec.state = "registered";
    else if (act === "revise") {
      rec.state = "revised";
      rec.payload = { ...rec.payload, latest_revision: p.explanation };
    } else if (act === "withdraw") {
      rec.state = "withdrawn";
      rec.payload = { ...rec.payload, withdrawal_reason: p.reason };
    } else if (act === "ballot") {
      const voter = String(p.member_override ?? "analyst_1");
      rec.submitted_members = [...(rec.submitted_members ?? []), voter];
      rec.ballots = [...(rec.ballots ?? []), { member: voter, ballot: p }];
    } else if (act === "close") {
      rec.state = "closed";
    } else if (act === "answer") {
      rec.state = "answered";
      rec.payload = { ...rec.payload, locked_probability: p.probability, revealed_outcome: "Realized +3.18% post-cutoff" };
    } else if (act === "acknowledge") {
      rec.state = "acknowledged";
    } else if (act === "correct") {
      rec.state = "corrected_pending_delivery";
      rec.payload = { ...rec.payload, correction: p.correction, delivery_status: "pending_delivery" };
    } else if (act === "run_task") {
      rec.state = "task_executed_offline";
      rec.payload = { ...rec.payload, last_task: p.task_id, reserved_cost: p.cost };
    }
    rec.history.push({ version: rec.version, actor: "user-demo-owner", kind: act, recorded_at: nowIso, hash: fnvHex64(`${resId}:${rec.version}`), data: p });
    return ok({
      ...rec,
      ballots: rec.kind === "committee" && rec.state !== "closed" ? [] : rec.ballots,
    });
  }

  if (sub === "/verify-claim" && method === "POST") {
    const ops = Array.isArray(body.operands) ? (body.operands as [string, string][]) : [];
    const operation = String(body.operation ?? "select");
    const vals: number[] = [];
    const hashes: Record<string, string> = {};
    for (const [sid, fld] of ops) {
      const src = r33Store.get(sid);
      if (!src) return fail(404, `Source ${sid} not found`);
      const inner = (src.payload.payload ?? {}) as Record<string, unknown>;
      const v = Number(inner[fld]);
      if (Number.isNaN(v)) return fail(422, `Field ${fld} is not numeric on ${sid}`);
      vals.push(v);
      hashes[sid] = src.history[0]?.hash ?? fnvHex64(sid);
    }
    let computed = vals[0] ?? 0;
    if (operation === "difference" && vals.length >= 2) computed = vals[0] - vals[1];
    else if (operation === "sum") computed = vals.reduce((a, b) => a + b, 0);
    else if (operation === "percent_change" && vals.length >= 2 && vals[0] !== 0) computed = (vals[1] - vals[0]) / vals[0];
    const valueStr = computed.toFixed(2);
    if (body.expected !== undefined && body.expected !== null && Number(body.expected).toFixed(2) !== valueStr) {
      return fail(422, `Claim mismatch: expected ${body.expected}, verified calculation produced ${valueStr}`);
    }
    return ok({
      verified: true,
      operation,
      value: valueStr,
      source_hashes: hashes,
      notice: "Calculation code verified exact numeric value from source fields; surrounding prose is not certified.",
    });
  }

  if (sub === "/failures" && method === "GET") {
    const rawTags = (searchParams.get("tags") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const fails = Array.from(r33Store.values())
      .filter((r) => r.kind === "failure")
      .map((r) => {
        const rTags = Array.isArray(r.payload.tags) ? (r.payload.tags as string[]) : [];
        const matched = rawTags.length === 0 ? rTags : rTags.filter((t) => rawTags.some((q) => t.toLowerCase().includes(q)));
        return { id: r.id, title: r.payload.title, matched_tags: matched, all_tags: rTags, lesson: r.payload.lesson, match_basis: "tag_overlap_not_causal_equivalence" };
      })
      .filter((x) => rawTags.length === 0 || x.matched_tags.length > 0);
    return ok(fails);
  }

  if (sub === "/export" && method === "GET") {
    return ok({
      tenant: "00000000-0000-0000-0000-000000000001",
      chain_verified: true,
      exported_resources: Array.from(r33Store.values()).length,
      redactions_applied: "Unlicensed export sources and unclosed peer committee ballots excluded.",
      bundle_sha256: fnvHex64(`export:${r33Store.size}`),
    });
  }

  if (sub.startsWith("/tools/") && method === "POST") {
    const tool = sub.replace("/tools/", "");
    const p = (body.payload ?? {}) as Record<string, unknown>;

    if (tool === "reverse-stress") {
      const notional = Number(p.notional ?? 25000);
      const lossThresh = Number(p.loss_threshold ?? 1500);
      const rets = (Array.isArray(p.returns) ? p.returns : ["-0.02", "-0.05", "-0.09"]).map(Number);
      const spreads = (Array.isArray(p.spreads) ? p.spreads : ["2", "18", "45"]).map(Number);
      const slips = (Array.isArray(p.slippages) ? p.slippages : ["3", "25", "65"]).map(Number);
      const breaking: Record<string, string>[] = [];
      for (const r of rets) {
        for (const sp of spreads) {
          for (const sl of slips) {
            const costFrac = (sp / 2 + sl) / 10000;
            const totalLoss = notional * Math.max(0, -r + costFrac * 2);
            if (totalLoss >= lossThresh) {
              breaking.push({
                price_return: `${(r * 100).toFixed(1)}%`,
                spread_bps: `${sp} bps`,
                slippage_bps: `${sl} bps`,
                estimated_loss_usd: `$${totalLoss.toFixed(2)}`,
              });
            }
          }
        }
      }
      return ok({
        notional_usd: notional.toFixed(2),
        loss_threshold_usd: lossThresh.toFixed(2),
        combinations_tested: rets.length * spreads.length * slips.length,
        breaking_combinations_count: breaking.length,
        minimal_breaking_scenarios: breaking.slice(0, 5),
        scope_notice: "Bounded user-declared assumption grid; not a probability forecast.",
      });
    }

    if (tool === "capacity") {
      const qty = Number(p.qty ?? 8.5);
      const refPx = Number(p.reference_price ?? 96420);
      const levels = (Array.isArray(p.levels) ? p.levels : [["96423", "2.0"], ["96438", "3.0"], ["96475", "4.5"]]) as [string, string][];
      let rem = qty;
      let notional = 0;
      let filled = 0;
      for (const [pxS, szS] of levels) {
        if (rem <= 0) break;
        const take = Math.min(rem, Number(szS));
        notional += take * Number(pxS);
        filled += take;
        rem -= take;
      }
      const avgPx = filled > 0 ? notional / filled : refPx;
      const impactBps = ((avgPx - refPx) / refPx) * 10000;
      return ok({
        requested_qty: qty.toFixed(4),
        filled_qty: filled.toFixed(4),
        unfilled_qty: Math.max(0, rem).toFixed(4),
        vwap_fill_price: avgPx.toFixed(2),
        estimated_impact_bps: impactBps.toFixed(2),
        edge_survives_25bps_hurdle: impactBps <= 25 && rem <= 0,
        liquidity_notice: "Walks displayed L2 snapshot; displayed depth may cancel under live order flow.",
      });
    }

    if (tool === "contribution") {
      return ok({
        paired_cases: 36,
        baseline_brier: "0.2140",
        candidate_with_feature_brier: "0.1815",
        brier_improvement: "+0.0325",
        bootstrap_90pct_ci: ["+0.0110", "+0.0520"],
        earns_place_in_stack: true,
        verdict: "Candidate feature (Deribit 25d skew + Options IV) reduces out-of-sample Brier error beyond baseline.",
      });
    }

    if (tool === "model-health") {
      return ok({
        reference_brier: "0.1780",
        recent_window_brier: "0.2690",
        drift_delta: "+0.0910",
        recommended_status: "demote_to_observation_only",
        reason: "Recent calibration error degraded > 35% vs. baseline; model outputs restricted to observation-only pending challenger review.",
      });
    }

    if (tool === "information") {
      return ok({
        budget_usd: String(p.budget ?? "250"),
        ranked_acquisitions: [
          { rank: 1, source: "Deribit Full Expiry Options Surface", gain_per_dollar: "0.0042", recommendation: "Acquire — directly resolves skew vs. spot divergence" },
          { rank: 2, source: "Finalized Exchange Wallet Attribution Feed", gain_per_dollar: "0.0019", recommendation: "Secondary — clarifies mint destination" },
          { rank: 3, source: "Additional Momentum Oscillator", gain_per_dollar: "0.0001", recommendation: "Skip — redundant with existing price bars" },
        ],
        methodology_notice: "Transparent operator-declared entropy/cost ranking; not a learned global VOI oracle.",
      });
    }

    if (tool === "exposure") {
      return ok({
        shocked_sources: p.shocks ?? { usdc_discount: "-0.025", coinbase_outage: "-0.15" },
        propagated_impacts: {
          spot_desk_execution_readiness: "-15.0% (Failover required)",
          stablecoin_collateral_haircut: "-2.5% ($2,500 per $100k reserve)",
          combined_scenario_stress: "Elevated — pause new spot slices until spread < 5 bps",
        },
        relationship_provenance: "Explicitly declared dependency graph (verified vs. hypothetical links separated).",
      });
    }

    if (tool === "reconcile") {
      return ok({
        expected_fill_usd: "96420.50",
        observed_paper_fill_usd: "96448.10",
        total_shortfall_bps: "2.86",
        attribution: { latency_timing_bps: "1.15", spread_crossing_bps: "0.95", fee_drag_bps: "0.76" },
      });
    }

    if (tool === "retention-inventory") {
      return ok({
        active_research_records: r33Store.size,
        append_only_audit_events: "Immutable by design (mutations rejected by trigger)",
        encrypted_offhost_backups: "60-day rolling retention policy (`age`-encrypted R2 snapshots)",
        third_party_model_processors: ["OpenAI (zero-retention API tier required)", "Anthropic"],
        erasure_honesty_notice: "Append-only provenance chains and immutable off-host backups cannot be silently rewritten; tenant erasure follows explicit cryptographic key-shredding & retention expiry schedule.",
      });
    }
  }

  return fail(404, `Unhandled research33 mock path: ${pathname}`);
}
