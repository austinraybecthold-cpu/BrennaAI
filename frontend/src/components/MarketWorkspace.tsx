"use client";

import { useCallback, useEffect, useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";
import { AiWarRoom } from "./AiWarRoom";
import { CryptoTrendChart, EquityCurveChart, MicrostructureBars, SparklineSvg } from "./Charts";
import { CopyButton, CryptoTokenIcon, ShieldCheckIcon } from "./Icons";

interface Props {
  token: string | null;
  onLoopStep: (step: string) => void;
}

type Timeframe = "24H" | "7D" | "30D" | "90D";
type TrendFilter = "all" | "bullish" | "consolidating" | "elevated_risk";

interface CryptoAsset {
  symbol: string;
  name: string;
  spot_price: number;
  change_24h_pct: number;
  change_7d_pct: number;
  change_30d_pct: number;
  volume_24h_usd: number;
  spread_bps: number;
  realized_vol_pct: number;
  trend: "bullish" | "consolidating" | "elevated_risk";
  vpin: number;
  ofi: number[];
  equity: number[];
  bench: number[];
  series: Record<Timeframe, number[]>;
}

interface PaperOrder {
  order_id: string;
  symbol: string;
  side: string;
  notional_usd: string;
  mode: string;
  status: string;
}

interface PortfolioSummary {
  starting_cash_usd: string;
  cash_usd: string;
  spot_market_value_usd: string;
  total_equity_usd: string;
  spot_weight_pct: string;
  kill_switch_active: boolean;
  holdings: {
    symbol: string;
    units: string;
    avg_entry_usd: string;
    mark_price_usd: string;
    market_value_usd: string;
    unrealized_pnl_usd: string;
  }[];
}

interface PitEvent {
  event_id: string;
  symbol: string;
  source: string;
  headline: string;
  available_at: string;
  bias: string;
}

const FALLBACK_ASSETS: CryptoAsset[] = [
  {
    symbol: "BTC-USD",
    name: "Bitcoin",
    spot_price: 96420.5,
    change_24h_pct: 2.84,
    change_7d_pct: 6.42,
    change_30d_pct: 14.9,
    volume_24h_usd: 38400000000,
    spread_bps: 1.2,
    realized_vol_pct: 42.5,
    trend: "bullish",
    vpin: 0.25,
    ofi: [0.3, 0.9, 0.45, 1.1],
    equity: [1.0, 1.008, 1.014, 1.021, 1.0185],
    bench: [1.0, 1.004, 1.007, 1.009, 1.01],
    series: {
      "24H": [93750, 94210, 94890, 94520, 95380, 95910, 96420.5],
      "7D": [90600, 91450, 92300, 91800, 93600, 95120, 96420.5],
      "30D": [83900, 85800, 88100, 87400, 90800, 93900, 96420.5],
      "90D": [68500, 73200, 78900, 82400, 87600, 92100, 96420.5],
    },
  },
  {
    symbol: "ETH-USD",
    name: "Ethereum",
    spot_price: 3485.2,
    change_24h_pct: 1.62,
    change_7d_pct: 4.18,
    change_30d_pct: 11.4,
    volume_24h_usd: 19200000000,
    spread_bps: 1.8,
    realized_vol_pct: 51.2,
    trend: "bullish",
    vpin: 0.34,
    ofi: [0.15, 0.55, -0.2, 0.65],
    equity: [1.0, 0.996, 1.004, 1.011, 1.015],
    bench: [1.0, 0.995, 0.999, 1.003, 1.004],
    series: {
      "24H": [3428, 3440, 3415, 3452, 3468, 3474, 3485.2],
      "7D": [3345, 3360, 3392, 3375, 3418, 3460, 3485.2],
      "30D": [3128, 3190, 3260, 3225, 3340, 3410, 3485.2],
      "90D": [2540, 2710, 2890, 3040, 3180, 3350, 3485.2],
    },
  },
];

export function MarketWorkspace({ token, onLoopStep }: Props) {
  const [assets, setAssets] = useState<CryptoAsset[]>(FALLBACK_ASSETS);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("BTC-USD");
  const [timeframe, setTimeframe] = useState<Timeframe>("7D");
  const [trendFilter, setTrendFilter] = useState<TrendFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [blotterTab, setBlotterTab] = useState<"orders" | "holdings">("orders");

  const [killSwitch, setKillSwitch] = useState(false);
  const [orderSide, setOrderSide] = useState<"buy" | "sell">("buy");
  const [notionalUsd, setNotionalUsd] = useState<string>("1000.00");
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [pitCutoff, setPitCutoff] = useState<string>("2026-12-01T12:00:00Z");
  const [pitEvents, setPitEvents] = useState<PitEvent[]>([]);
  const [replay, setReplay] = useState<{ net_return: string; max_drawdown: string; beats_baseline: boolean } | null>(null);
  const [walkForward, setWalkForward] = useState<{ leakage_check: string; selected_model: string } | null>(null);
  const [brokerLog, setBrokerLog] = useState<string | null>(null);
  const [multiFeed, setMultiFeed] = useState<{
    engine_scope_pair: string;
    data_provenance: string;
    feeds: {
      coinbase_spot: { ofi_base_units: string; tbsr_ratio: string | null; vpin_note: string };
      polymarket_macro: { window: string; shock_alert: boolean; prob_shift_pp: string };
      deribit_options: { signed_25d_skew_iv_pts: string | null; methodology: string };
      ethereum_erc20: { net_mint_burn_units: string; unit_notice: string };
    };
    receipt_chain: {
      sha256_hash: string;
      chain_verified: boolean;
      postmortem_24h: { status: string; reference_price?: string; observed_open?: string; spot_change?: string; notice?: string };
    };
  } | null>(null);
  const [probeSummary, setProbeSummary] = useState<string | null>(null);
  const [stressScenario, setStressScenario] = useState<"steady_accumulation" | "liquidity_cascade" | "macro_rate_shock">("steady_accumulation");
  const [strategyMatrix, setStrategyMatrix] = useState<{
    scenario: string;
    limitation_notice: string;
    strategies: {
      strategy: string;
      net_return_pct: string;
      max_drawdown_pct: string;
      sharpe: string;
      sortino: string;
      costs_usd: string;
      beats_buy_hold: boolean;
    }[];
  } | null>(null);
  const [claimValidationMsg, setClaimValidationMsg] = useState<string | null>(null);

  async function runFourStrategyCompare(scen = stressScenario) {
    setStressScenario(scen);
    onLoopStep("compare");
    const res = await apiFetch<typeof strategyMatrix>(
      "/api/v1/market/replay/compare-strategies",
      {
        method: "POST",
        body: JSON.stringify({ symbol: activeAsset.symbol, scenario: scen }),
      },
      token,
    );
    if (res.ok && res.data) {
      setStrategyMatrix(res.data);
    }
  }

  async function runNumericalClaimCheck() {
    onLoopStep("independently verify");
    const res = await apiFetch<{
      citation_id: string;
      all_bound_verified: boolean;
      checks: { field: string; claimed: string; authoritative: string; verified: boolean }[];
    }>(
      "/api/v1/market/war-room/validate-claims",
      {
        method: "POST",
        body: JSON.stringify({
          symbol: activeAsset.symbol,
          claims: [
            { field: "spot_price", claimed_value: activeAsset.spot_price, tolerance: 0.5 },
            { field: "spread_bps", claimed_value: activeAsset.spread_bps, tolerance: 0.1 },
            { field: "vpin", claimed_value: activeAsset.vpin, tolerance: 0.02 },
          ],
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setClaimValidationMsg(
        `${res.data.all_bound_verified ? "PASS" : "DRIFT DETECTED"} · Bound ${res.data.checks.length}/3 numeric claims against ${res.data.citation_id}`,
      );
    }
  }

  async function runFeedSchemaProbe() {
    onLoopStep("detect");
    const res = await apiFetch<{
      overall_mode: string;
      connectors: {
        coinbase: { bid: string; ask: string; spread_bps: string };
        polymarket: { markets_sampled: number };
        deribit: { active_option_contracts: number; skew_25d_demo_iv_pts: string };
      };
    }>(`/api/v1/market/live-feed-probe?symbol=${encodeURIComponent(activeAsset.symbol)}`, {}, token);
    if (res.ok && res.data) {
      const c = res.data.connectors;
      setProbeSummary(
        `Mode: ${res.data.overall_mode} · Coinbase ${c.coinbase.bid}/${c.coinbase.ask} (${c.coinbase.spread_bps} bps) · Polymarket ${c.polymarket.markets_sampled} mkts · Deribit ${c.deribit.active_option_contracts} opts (25Δ ${c.deribit.skew_25d_demo_iv_pts})`,
      );
    }
  }

  const refreshPortfolioAndOrders = useCallback(async () => {
    if (!token) return;
    const [ordRes, portRes] = await Promise.all([
      apiFetch<{ orders: PaperOrder[]; kill_switch_active: boolean }>("/api/v1/market/paper-broker/orders", {}, token),
      apiFetch<PortfolioSummary>("/api/v1/market/paper-broker/portfolio", {}, token),
    ]);
    if (ordRes.ok && ordRes.data) {
      setOrders(ordRes.data.orders);
      setKillSwitch(ordRes.data.kill_switch_active);
    }
    if (portRes.ok && portRes.data) {
      setPortfolio(portRes.data);
    }
  }, [token]);

  const loadPitEvents = useCallback(
    async (cutoff: string) => {
      if (!token) return;
      const res = await apiFetch<{ events: PitEvent[] }>(
        `/api/v1/market/pit-events?as_of=${encodeURIComponent(cutoff)}`,
        {},
        token,
      );
      if (res.ok && res.data) {
        setPitEvents(res.data.events);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!token) return;
    apiFetch<{ assets: CryptoAsset[] }>("/api/v1/market/assets", {}, token).then((res) => {
      if (res.ok && res.data?.assets?.length) {
        setAssets(res.data.assets);
      }
    });
    refreshPortfolioAndOrders();
    loadPitEvents(pitCutoff);
    apiFetch<typeof multiFeed>(
      `/api/v1/market/multi-feed-telemetry?symbol=${encodeURIComponent(selectedSymbol)}`,
      {},
      token,
    ).then((res) => {
      if (res.ok && res.data) setMultiFeed(res.data);
    });
  }, [token, pitCutoff, selectedSymbol, refreshPortfolioAndOrders, loadPitEvents]);

  const filteredAssets = assets.filter((a) => {
    const matchesTrend = trendFilter === "all" || a.trend === trendFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery = !q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
    return matchesTrend && matchesQuery;
  });

  const activeAsset =
    assets.find((a) => a.symbol === selectedSymbol) ?? filteredAssets[0] ?? assets[0] ?? FALLBACK_ASSETS[0];

  const parsedNotional = Math.max(0, Number(notionalUsd) || 0);
  const estFeeUsd = (parsedNotional * 0.0005).toFixed(2);
  const estSlipUsd = (parsedNotional * 0.0002).toFixed(2);
  const estUnits = activeAsset.spot_price > 0 ? (parsedNotional / activeAsset.spot_price).toFixed(6) : "0.000000";

  async function runReplay() {
    onLoopStep("compare");
    const res = await apiFetch<{ net_return: string; max_drawdown: string; beats_baseline: boolean }>(
      "/api/v1/market/replay/run",
      {
        method: "POST",
        body: JSON.stringify({
          periods: [
            { gross_return: "0.025", turnover: "1.0", baseline_return: "0.01" },
            { gross_return: "-0.005", turnover: "1.0", baseline_return: "0.00" },
          ],
          fee_bps: "5",
          slippage_bps: "2",
          periods_per_year: 252,
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setReplay(res.data);
    }
  }

  async function runWalkForward() {
    onLoopStep("measure");
    const res = await apiFetch<{ leakage_check: string; selected_model: string }>(
      "/api/v1/market/ml/walk-forward",
      {
        method: "POST",
        body: JSON.stringify({
          train_end: "2026-10-01T00:00:00Z",
          test_start: "2026-10-02T00:00:00Z",
          replay: {
            periods: [
              { gross_return: "0.022", turnover: "1.0", baseline_return: "0.009" },
              { gross_return: "0.011", turnover: "0.8", baseline_return: "0.005" },
            ],
            fee_bps: "5",
            slippage_bps: "2",
            periods_per_year: 252,
          },
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      setWalkForward(res.data);
    }
  }

  async function toggleKillSwitch() {
    const next = !killSwitch;
    const res = await apiFetch<{ kill_switch_active: boolean }>(
      `/api/v1/market/paper-broker/kill-switch?active=${next}`,
      { method: "POST" },
      token,
    );
    if (res.ok && res.data) {
      setKillSwitch(res.data.kill_switch_active);
      setBrokerLog(res.data.kill_switch_active ? "Kill switch ARMED: all spot paper orders halted." : "Spot paper broker armed.");
    }
  }

  async function submitPaperOrder(leverage: string, overrideSide?: "buy" | "sell", overrideNotional?: string) {
    const side = overrideSide ?? orderSide;
    const notional = overrideNotional ?? (notionalUsd || "1000.00");
    onLoopStep("act");
    const res = await apiFetch<PaperOrder>(
      "/api/v1/market/paper-broker/orders",
      {
        method: "POST",
        body: JSON.stringify({
          symbol: activeAsset.symbol,
          side,
          notional_usd: notional,
          leverage,
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      onLoopStep("independently verify");
      setBrokerLog(
        `Filled simulated ${activeAsset.symbol} ${side.toUpperCase()} spot order ${res.data.order_id} ($${res.data.notional_usd}).`,
      );
      await refreshPortfolioAndOrders();
    } else {
      setBrokerLog(`Policy Guardrail Enforced (HTTP ${res.status}): ${res.error}`);
    }
  }

  function exportBlotterCsv() {
    const header = "order_id,symbol,side,notional_usd,mode,status\n";
    const rows = orders.map((o) => `${o.order_id},${o.symbol},${o.side},${o.notional_usd},${o.mode},${o.status}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "brenna-spot-blotter.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Portfolio Overview Strip */}
      {portfolio && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
            <div className="text-type-xs uppercase tracking-wider text-muted">Simulated Account Equity</div>
            <div className="mt-2 font-sans text-2xl font-semibold tracking-tight tabular-nums text-ink">
              ${Number(portfolio.total_equity_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
            <div className="text-type-xs uppercase tracking-wider text-muted">USD Cash Reserve</div>
            <div className="mt-2 font-sans text-2xl font-semibold tracking-tight tabular-nums text-accent-emerald">
              ${Number(portfolio.cash_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
            <div className="text-type-xs uppercase tracking-wider text-muted">Crypto Spot Exposure</div>
            <div className="mt-2 flex items-baseline gap-2 tabular-nums">
              <span className="font-sans text-2xl font-semibold tracking-tight text-accent-champagne">
                ${Number(portfolio.spot_market_value_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
              <span className="font-mono text-type-xs text-muted">({portfolio.spot_weight_pct}%)</span>
            </div>
          </div>
          <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5">
            <div className="text-type-xs uppercase tracking-wider text-muted">Leverage &amp; Custody Policy</div>
            <div className="mt-2 flex items-center gap-2 font-sans text-lg font-semibold text-verified">
              <ShieldCheckIcon className="h-5 w-5 shrink-0" />
              <span>{portfolio.holdings.length} Held · 1.0x Lock</span>
            </div>
          </div>
        </div>
      )}

      {/* Institutional Split Terminal: Left 8-Col Chart/Analytics + Right 4-Col Progressive Order Ticket */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* Active Pair Telemetry Header */}
          <div className="card-specular flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline border-line bg-surface/95 p-5">
            <div className="flex items-center gap-3.5">
              <CryptoTokenIcon symbol={activeAsset.symbol} className="h-10 w-10" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-sans text-xl font-bold tracking-tight text-ink">{activeAsset.symbol}</span>
                  <span className="rounded-full border border-hairline border-line bg-raised px-2.5 py-0.5 text-[11px] text-muted">
                    {activeAsset.name} Spot
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-3 font-mono text-type-xs tabular-nums text-muted">
                  <span className="font-semibold text-ink">
                    ${activeAsset.spot_price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className={activeAsset.change_24h_pct >= 0 ? "text-accent-emerald" : "text-failed"}>
                    {activeAsset.change_24h_pct >= 0 ? "+" : ""}
                    {activeAsset.change_24h_pct.toFixed(2)}% (24h)
                  </span>
                  <span>Vol ${(activeAsset.volume_24h_usd / 1e9).toFixed(2)}B</span>
                  <span>Spread {activeAsset.spread_bps.toFixed(1)} bps</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["24H", "7D", "30D", "90D"] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`rounded-full border border-hairline px-3 py-1 font-mono text-type-xs transition ${
                    timeframe === tf
                      ? "border-accent-champagne bg-raised text-accent-champagne"
                      : "border-line bg-raised/40 text-muted hover:text-ink"
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <CryptoTrendChart symbol={activeAsset.symbol} timeframe={timeframe} prices={activeAsset.series[timeframe]} />

          <div className="grid gap-4 md:grid-cols-2">
            <EquityCurveChart strategyPoints={activeAsset.equity} benchmarkPoints={activeAsset.bench} />
            <MicrostructureBars ofiValues={activeAsset.ofi} vpin={activeAsset.vpin} />
          </div>
        </div>

        {/* Dedicated Right-Hand Progressive Spot Order Ticket */}
        <div id="spine-propose" className="scroll-mt-24 card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5 space-y-4 lg:col-span-4">
          <div id="spine-recover" className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold text-ink">Spot Paper Ticket</h2>
              <p className="text-[11px] text-muted">Unlevered 1.0x execution only</p>
            </div>
            <button
              type="button"
              onClick={toggleKillSwitch}
              className={`shrink-0 whitespace-nowrap rounded-full border border-hairline px-3 py-1 font-mono text-[11px] transition ${
                killSwitch
                  ? "border-denied-border bg-denied-surface text-denied"
                  : "border-verified-border bg-verified-surface text-verified"
              }`}
            >
              {killSwitch ? "Kill Switch: ON" : "● Armed"}
            </button>
          </div>

          {/* Asymmetric Buy / Sell Tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-hairline border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setOrderSide("buy")}
              className={`rounded-lg py-2 font-mono text-type-xs font-semibold transition ${
                orderSide === "buy" ? "bg-accent-emerald text-canvas" : "text-muted hover:text-ink"
              }`}
            >
              BUY SPOT
            </button>
            <button
              type="button"
              onClick={() => setOrderSide("sell")}
              className={`rounded-lg py-2 font-mono text-type-xs font-semibold transition ${
                orderSide === "sell" ? "bg-denied-surface text-denied border border-hairline border-denied-border" : "text-muted hover:text-ink"
              }`}
            >
              SELL SPOT
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-type-xs text-muted">
              Notional Allocation (USD)
              <input
                type="text"
                value={notionalUsd}
                onChange={(e) => setNotionalUsd(e.target.value)}
                aria-label="Notional USD"
                className="mt-1 w-full rounded-xl border border-hairline border-control bg-surface px-3.5 py-2 font-mono text-type-sm tabular-nums text-ink"
              />
            </label>
            <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
              {[
                ["$500", "500.00"],
                ["$1,000", "1000.00"],
                ["$5,000", "5000.00"],
                ["$10,000", "10000.00"],
              ].map(([lbl, val]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setNotionalUsd(val)}
                  className="rounded-lg border border-hairline border-line bg-surface py-1 text-muted transition hover:border-accent-champagne hover:text-ink"
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Transparent Pre-Trade Cost & Guardrail Sheet */}
          <div className="rounded-xl border border-hairline border-line bg-surface p-3.5 space-y-1.5 font-mono text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted">Est. Spot Quantity</span>
              <span className="text-ink">{estUnits} {activeAsset.symbol.split("-")[0]}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Modeled Fee (5 bps)</span>
              <span className="text-ink">${estFeeUsd}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Modeled Slippage (2 bps)</span>
              <span className="text-ink">${estSlipUsd}</span>
            </div>
            <div className="flex justify-between border-t border-hairline border-line/60 pt-1.5">
              <span className="text-muted">Leverage Policy Cap</span>
              <span className="text-verified">1.0x Spot Lock</span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => submitPaperOrder("1")}
              className="w-full rounded-full bg-accent-emerald px-4 py-2.5 text-type-xs font-semibold text-canvas shadow transition hover:opacity-90"
            >
              Submit {orderSide.toUpperCase()} {activeAsset.symbol} Spot Order
            </button>
            <button
              type="button"
              onClick={() => submitPaperOrder("5")}
              className="w-full rounded-full border border-hairline border-denied-border bg-denied-surface px-4 py-2 text-type-xs font-medium text-denied transition hover:opacity-90"
            >
              Verify 1x Spot-Only Guardrail (5x Test)
            </button>
          </div>

          {brokerLog && (
            <div className="rounded-xl border border-hairline border-line bg-surface p-2.5 font-mono text-[11px] text-ink">
              {brokerLog}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Pair Crypto Spot Screener */}
      <div className="card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["all", "All Spot Pairs"],
                ["bullish", "Constructive"],
                ["consolidating", "Consolidating"],
                ["elevated_risk", "Elevated VPIN"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTrendFilter(key)}
                className={`rounded-full border border-hairline px-3 py-1 text-type-xs transition ${
                  trendFilter === key
                    ? "border-accent-emerald bg-verified-surface text-verified"
                    : "border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter pair (BTC, SOL, ETH)..."
            aria-label="Filter crypto spot pairs"
            className="w-full rounded-full border border-hairline border-control bg-surface px-3.5 py-1.5 text-type-xs text-ink sm:w-64"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-type-xs tabular-nums">
            <thead>
              <tr className="border-b border-hairline border-line text-muted">
                <th className="py-2 pr-3">Asset</th>
                <th className="py-2 pr-3">Spot Price</th>
                <th className="py-2 pr-3">24H</th>
                <th className="py-2 pr-3">7D</th>
                <th className="py-2 pr-3">24H Vol</th>
                <th className="py-2 pr-3">Spread</th>
                <th className="py-2 pr-3">VPIN</th>
                <th className="py-2">Curve</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map((a) => {
                const selected = a.symbol === activeAsset.symbol;
                return (
                  <tr
                    key={a.symbol}
                    onClick={() => {
                      setSelectedSymbol(a.symbol);
                      onLoopStep("detect");
                    }}
                    className={`cursor-pointer border-b border-hairline border-line/50 transition ${
                      selected ? "bg-surface text-ink" : "text-muted hover:bg-surface/60 hover:text-ink"
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-ink">
                      <div className="flex items-center gap-2">
                        <CryptoTokenIcon symbol={a.symbol} className="h-5 w-5 shrink-0" />
                        <span>{a.symbol}</span>
                        <span className="font-sans font-normal text-muted">· {a.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">${a.spot_price.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                    <td className={`py-2.5 pr-3 ${a.change_24h_pct >= 0 ? "text-accent-emerald" : "text-failed"}`}>
                      {a.change_24h_pct >= 0 ? "+" : ""}
                      {a.change_24h_pct.toFixed(2)}%
                    </td>
                    <td className={`py-2.5 pr-3 ${a.change_7d_pct >= 0 ? "text-accent-emerald" : "text-failed"}`}>
                      {a.change_7d_pct >= 0 ? "+" : ""}
                      {a.change_7d_pct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 pr-3">${(a.volume_24h_usd / 1e9).toFixed(2)}B</td>
                    <td className="py-2.5 pr-3">{a.spread_bps.toFixed(1)} bps</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          a.vpin >= 0.5 ? "bg-denied-surface text-denied" : "bg-verified-surface text-verified"
                        }`}
                      >
                        {a.vpin.toFixed(2)}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <SparklineSvg points={a.series[timeframe]} positive={a.change_7d_pct >= 0} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-Venue Institutional Feed Matrix + 24h Post-Mortem Chain (Crypto Master Engine) */}
      {multiFeed && (
        <div id="spine-measure" className="scroll-mt-24 card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-4">
          <div id="spine-detect" className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent-champagne">
                Multi-Venue Microstructure · {multiFeed.engine_scope_pair}
              </div>
              <h2 className="mt-0.5 font-semibold text-ink">
                4-Feed Institutional Telemetry &amp; Genesis SHA-256 Post-Mortem Chain
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runFeedSchemaProbe}
                className="rounded-full border border-hairline border-control bg-surface px-3 py-1 font-mono text-[11px] text-ink transition hover:border-accent-emerald"
              >
                Probe Public Feed Schemas
              </button>
              <span className="rounded-full border border-hairline border-verified-border bg-verified-surface px-3 py-1 font-mono text-[11px] text-verified">
                Provenance: {multiFeed.data_provenance}
              </span>
            </div>
          </div>
          {probeSummary && (
            <div className="rounded-xl border border-hairline border-accent-emerald/50 bg-verified-surface px-3.5 py-2 font-mono text-[11px] text-verified">
              ✓ {probeSummary}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
                <span>Coinbase Spot L2</span>
                <span className="text-verified">● Active</span>
              </div>
              <div className="mt-2 font-mono text-sm font-semibold text-ink tabular-nums">
                OFI {multiFeed.feeds.coinbase_spot.ofi_base_units} · TBSR {multiFeed.feeds.coinbase_spot.tbsr_ratio ?? "N/A"}x
              </div>
              <p className="mt-1 text-[11px] text-muted">{multiFeed.feeds.coinbase_spot.vpin_note}</p>
            </div>

            <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
                <span>Polymarket Event Stream</span>
                <span className={multiFeed.feeds.polymarket_macro.shock_alert ? "text-accent-champagne" : "text-verified"}>
                  {multiFeed.feeds.polymarket_macro.shock_alert ? "▲ Shock (>8pp)" : "● Calm"}
                </span>
              </div>
              <div className="mt-2 font-mono text-sm font-semibold text-ink tabular-nums">
                {multiFeed.feeds.polymarket_macro.prob_shift_pp} / 15m
              </div>
              <p className="mt-1 text-[11px] text-muted">{multiFeed.feeds.polymarket_macro.window}</p>
            </div>

            <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
                <span>Deribit Options Surface</span>
                <span className="text-verified">● Interpolated</span>
              </div>
              <div className="mt-2 font-mono text-sm font-semibold text-ink tabular-nums">
                25Δ Skew: {multiFeed.feeds.deribit_options.signed_25d_skew_iv_pts ?? "Null"} IV pts
              </div>
              <p className="mt-1 text-[11px] text-muted">{multiFeed.feeds.deribit_options.methodology}</p>
            </div>

            <div className="rounded-xl border border-hairline border-line bg-surface p-3.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
                <span>Ethereum ERC-20 Scanner</span>
                <span className="text-verified">● Finalized</span>
              </div>
              <div className="mt-2 font-mono text-sm font-semibold text-ink tabular-nums">
                +{Number(multiFeed.feeds.ethereum_erc20.net_mint_burn_units).toLocaleString()} units
              </div>
              <p className="mt-1 text-[11px] text-muted">{multiFeed.feeds.ethereum_erc20.unit_notice}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline border-verified-border/60 bg-surface px-4 py-3 text-type-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 font-mono text-[11px] text-verified">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                <span>
                  24h Sealed Receipt Post-Mortem ({multiFeed.receipt_chain.postmortem_24h.status}) · Chain Verified:{" "}
                  {multiFeed.receipt_chain.chain_verified ? "PASS" : "FAIL"}
                </span>
              </div>
              <div className="font-mono text-ink tabular-nums">
                Ref ${multiFeed.receipt_chain.postmortem_24h.reference_price} → 24h Open $
                {multiFeed.receipt_chain.postmortem_24h.observed_open} (
                {(Number(multiFeed.receipt_chain.postmortem_24h.spot_change ?? 0) * 100).toFixed(2)}%)
              </div>
              <div className="text-[11px] text-muted">{multiFeed.receipt_chain.postmortem_24h.notice}</div>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-muted">
              <span>SHA-256: {multiFeed.receipt_chain.sha256_hash.slice(0, 18)}…</span>
              <CopyButton value={multiFeed.receipt_chain.sha256_hash} label="Copy Hash" />
            </div>
          </div>
        </div>
      )}

      {/* Research Validation + AI Council */}
      <div id="spine-investigate" className="scroll-mt-24 grid gap-5 lg:grid-cols-2">
        <div id="spine-compare" className="scroll-mt-24 space-y-5">
          <div className="card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-ink">Cost-Aware Replay &amp; Walk-Forward</h2>
              <span className="font-mono text-type-xs text-muted">5 bps fee · 2 bps slip</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={runReplay}
                className="rounded-full border border-hairline border-control bg-surface px-3.5 py-1.5 text-type-xs font-medium transition hover:border-accent-emerald"
              >
                Run {activeAsset.symbol} Replay
              </button>
              <button
                type="button"
                onClick={runWalkForward}
                className="rounded-full border border-hairline border-control bg-surface px-3.5 py-1.5 text-type-xs font-medium transition hover:border-accent-champagne"
              >
                Verify ML Walk-Forward
              </button>
              <button
                type="button"
                onClick={() => runFourStrategyCompare(stressScenario)}
                className="rounded-full bg-accent-emerald px-3.5 py-1.5 text-type-xs font-semibold text-canvas transition hover:opacity-90"
              >
                4-Strategy Matrix
              </button>
              <button
                type="button"
                onClick={runNumericalClaimCheck}
                className="rounded-full border border-hairline border-accent-champagne/60 bg-surface px-3.5 py-1.5 text-type-xs font-medium text-accent-champagne transition hover:border-accent-champagne"
              >
                Bind Numeric Citations
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {(
                [
                  ["steady_accumulation", "Steady Trend (Fixture)"],
                  ["liquidity_cascade", "Liquidity Shock (Fixture)"],
                  ["macro_rate_shock", "Macro Rate Chop (Fixture)"],
                ] as const
              ).map(([scKey, scLabel]) => (
                <button
                  key={scKey}
                  type="button"
                  onClick={() => runFourStrategyCompare(scKey)}
                  className={`rounded-full border border-hairline px-2.5 py-0.5 font-mono text-[10px] transition ${
                    stressScenario === scKey
                      ? "border-accent-emerald bg-verified-surface text-verified"
                      : "border-line bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {scLabel}
                </button>
              ))}
            </div>
            {claimValidationMsg && (
              <div className="rounded-xl border border-hairline border-verified-border bg-verified-surface px-3 py-2 font-mono text-[11px] text-verified">
                ✓ {claimValidationMsg}
              </div>
            )}
            {strategyMatrix && (
              <div className="overflow-x-auto rounded-xl border border-hairline border-line bg-surface p-3 space-y-1.5">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-hairline border-line text-muted">
                      <th className="py-1 pr-2">Baseline</th>
                      <th className="py-1 pr-2">Net Ret</th>
                      <th className="py-1 pr-2">Max DD</th>
                      <th className="py-1 pr-2">Sharpe</th>
                      <th className="py-1 pr-2">Costs</th>
                      <th className="py-1">vs Hold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {strategyMatrix.strategies.map((st) => (
                      <tr key={st.strategy} className="border-b border-hairline border-line/40">
                        <td className="py-1 pr-2 font-semibold uppercase text-ink">{st.strategy.replace("_", " ")}</td>
                        <td className="py-1 pr-2 text-accent-emerald">{st.net_return_pct}</td>
                        <td className="py-1 pr-2 text-muted">{st.max_drawdown_pct}</td>
                        <td className="py-1 pr-2 text-ink">{st.sharpe}</td>
                        <td className="py-1 pr-2 text-muted">${st.costs_usd}</td>
                        <td className="py-1 text-accent-champagne">
                          {st.strategy === "buy_hold" ? "Benchmark" : st.beats_buy_hold ? "▲ Outperforms" : "• Trails"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="text-[10px] text-muted">{strategyMatrix.limitation_notice}</div>
              </div>
            )}
            {replay && (
              <div className="rounded-xl border border-hairline border-verified-border bg-verified-surface p-3 font-mono text-type-xs text-verified">
                Net Return: {replay.net_return} · Max Drawdown: {replay.max_drawdown} ·{" "}
                {replay.beats_baseline ? "Outperforms Spot Hold" : "Trails Spot Hold"}
              </div>
            )}
            {walkForward && (
              <div className="rounded-xl border border-hairline border-line bg-surface p-3 font-mono text-type-xs text-ink">
                Anti-Leakage Check: {walkForward.leakage_check} · Selected: {walkForward.selected_model}
              </div>
            )}
          </div>

          <div className="card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-ink">Point-in-Time (PIT) Institutional Feed</h2>
                <p className="text-type-xs text-muted">Chronological cutoff withholds future disclosures.</p>
              </div>
              <select
                value={pitCutoff}
                onChange={(e) => setPitCutoff(e.target.value)}
                aria-label="PIT as-of cutoff"
                className="rounded-full border border-hairline border-control bg-surface px-3 py-1 font-mono text-type-xs text-ink"
              >
                <option value="2026-11-30T00:00:00Z">As of Nov 30</option>
                <option value="2026-12-01T12:00:00Z">As of Dec 01</option>
                <option value="2026-12-04T00:00:00Z">As of Dec 04</option>
              </select>
            </div>
            <ul className="space-y-2 text-type-xs">
              {pitEvents.map((ev) => (
                <li key={ev.event_id} className="rounded-xl border border-hairline border-line bg-surface p-3">
                  <div className="flex items-center justify-between font-mono text-[11px] text-muted">
                    <span className="text-accent-champagne">
                      {ev.symbol} · {ev.source}
                    </span>
                    <span>{ev.available_at.slice(0, 10)}</span>
                  </div>
                  <div className="mt-1 text-ink">{ev.headline}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <AiWarRoom
          title="Crypto Desk Specialist Council"
          subtitle={`Deliberate ${activeAsset.symbol} liquidity, VPIN toxicity, and fee drag across 4 specialists in real time.`}
          endpointPath={`/api/v1/market/war-room/stream?topic=${encodeURIComponent(activeAsset.symbol + " Spot Liquidity")}`}
          quickPrompts={[
            `Assess ${activeAsset.symbol} liquidity & VPIN risk`,
            `Should we rotate ${activeAsset.symbol} spot allocation?`,
            `Stress test ${activeAsset.symbol} spread & fee drag`,
          ]}
          token={token}
          onStart={() => onLoopStep("investigate")}
          actionButtonLabel={`Stage $1,000 ${activeAsset.symbol} Spot Order from Consensus`}
          onStageAction={() => submitPaperOrder("1", "buy", "1000.00")}
        />
      </div>

      {/* Tabbed Blotter & Positions Drawer */}
      <div id="spine-act" className="scroll-mt-24 card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBlotterTab("orders")}
              className={`rounded-full border border-hairline px-3.5 py-1 text-type-xs font-medium ${
                blotterTab === "orders" ? "border-accent-emerald bg-surface text-ink" : "border-line text-muted"
              }`}
            >
              Order Blotter ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setBlotterTab("holdings")}
              className={`rounded-full border border-hairline px-3.5 py-1 text-type-xs font-medium ${
                blotterTab === "holdings" ? "border-accent-emerald bg-surface text-ink" : "border-line text-muted"
              }`}
            >
              Active Spot Positions ({portfolio?.holdings.length ?? 0})
            </button>
          </div>
          {orders.length > 0 && (
            <button
              type="button"
              onClick={exportBlotterCsv}
              className="rounded-full border border-hairline border-control bg-surface px-3 py-1 font-mono text-[11px] text-muted hover:text-ink"
            >
              Export Blotter CSV
            </button>
          )}
        </div>

        {blotterTab === "orders" ? (
          orders.length === 0 ? (
            <p className="text-type-xs text-muted">No simulated spot fills yet — submit a spot order in the ticket above.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-type-xs tabular-nums">
                <thead>
                  <tr className="text-muted">
                    <th className="py-1.5 pr-3">Order ID</th>
                    <th className="py-1.5 pr-3">Pair</th>
                    <th className="py-1.5 pr-3">Side</th>
                    <th className="py-1.5 pr-3">Notional</th>
                    <th className="py-1.5">Verification</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.order_id} className="border-t border-hairline border-line/50">
                      <td className="py-1.5 pr-3 text-accent-champagne">{o.order_id}</td>
                      <td className="py-1.5 pr-3">{o.symbol}</td>
                      <td className="py-1.5 pr-3 uppercase">{o.side}</td>
                      <td className="py-1.5 pr-3">${o.notional_usd}</td>
                      <td className="py-1.5 text-verified">1.0x Spot · Simulated Fill</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !portfolio || portfolio.holdings.length === 0 ? (
          <p className="text-type-xs text-muted">No active spot positions held.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-type-xs tabular-nums">
              <thead>
                <tr className="text-muted">
                  <th className="py-1.5 pr-3">Asset</th>
                  <th className="py-1.5 pr-3">Units</th>
                  <th className="py-1.5 pr-3">Avg Entry</th>
                  <th className="py-1.5 pr-3">Mark Price</th>
                  <th className="py-1.5 pr-3">Market Value</th>
                  <th className="py-1.5">Unrealized P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.holdings.map((h) => (
                  <tr key={h.symbol} className="border-t border-hairline border-line/50">
                    <td className="py-1.5 pr-3 font-semibold text-ink">{h.symbol}</td>
                    <td className="py-1.5 pr-3">{h.units}</td>
                    <td className="py-1.5 pr-3">${h.avg_entry_usd}</td>
                    <td className="py-1.5 pr-3">${h.mark_price_usd}</td>
                    <td className="py-1.5 pr-3">${h.market_value_usd}</td>
                    <td className="py-1.5 text-accent-emerald">${h.unrealized_pnl_usd}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
