"use client";

import { useEffect, useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { apiFetch } from "../lib/api";
import { AiWarRoom } from "./AiWarRoom";
import { CryptoTrendChart, EquityCurveChart, MicrostructureBars, SparklineSvg } from "./Charts";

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

  const [killSwitch, setKillSwitch] = useState(false);
  const [orderSide, setOrderSide] = useState<"buy" | "sell">("buy");
  const [notionalUsd, setNotionalUsd] = useState<string>("1000.00");
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  const [replay, setReplay] = useState<{ net_return: string; max_drawdown: string; beats_baseline: boolean } | null>(null);
  const [walkForward, setWalkForward] = useState<{ leakage_check: string; selected_model: string } | null>(null);
  const [brokerLog, setBrokerLog] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch<{ assets: CryptoAsset[] }>("/api/v1/market/assets", {}, token).then((res) => {
      if (res.ok && res.data?.assets?.length) {
        setAssets(res.data.assets);
      }
    });
    apiFetch<{ orders: PaperOrder[]; kill_switch_active: boolean }>("/api/v1/market/paper-broker/orders", {}, token).then(
      (res) => {
        if (res.ok && res.data) {
          setOrders(res.data.orders);
          setKillSwitch(res.data.kill_switch_active);
        }
      },
    );
  }, [token]);

  const filteredAssets = assets.filter((a) => {
    const matchesTrend = trendFilter === "all" || a.trend === trendFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery = !q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
    return matchesTrend && matchesQuery;
  });

  const activeAsset =
    assets.find((a) => a.symbol === selectedSymbol) ?? filteredAssets[0] ?? assets[0] ?? FALLBACK_ASSETS[0];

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

  async function submitPaperOrder(leverage: string) {
    onLoopStep("act");
    const res = await apiFetch<PaperOrder>(
      "/api/v1/market/paper-broker/orders",
      {
        method: "POST",
        body: JSON.stringify({
          symbol: activeAsset.symbol,
          side: orderSide,
          notional_usd: notionalUsd || "1000.00",
          leverage,
        }),
      },
      token,
    );
    if (res.ok && res.data) {
      onLoopStep("independently verify");
      setOrders((prev) => [res.data!, ...prev]);
      setBrokerLog(
        `Filled simulated ${activeAsset.symbol} ${orderSide.toUpperCase()} spot order ${res.data.order_id} ($${res.data.notional_usd}).`,
      );
    } else {
      setBrokerLog(`Rejected (HTTP ${res.status}): ${res.error}`);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="text-type-xs uppercase tracking-wider text-accent-champagne">
            Crypto Spot Research &amp; Simulation · {assets.length} Spot Pairs · No Derivatives / No Leverage
          </p>
          <p className="mt-1 text-type-sm text-muted">
            {publicSiteCopy.products.marketIntelligence.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["24H", "7D", "30D", "90D"] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`rounded border border-hairline px-2.5 py-1 font-mono text-type-xs ${
                timeframe === tf
                  ? "border-accent-champagne bg-raised text-accent-champagne"
                  : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Crypto Spot Screener & Filter */}
      <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["all", "All Pairs"],
                ["bullish", "Bullish"],
                ["consolidating", "Consolidating"],
                ["elevated_risk", "Elevated Risk"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTrendFilter(key)}
                className={`rounded border border-hairline px-2.5 py-1 text-type-xs ${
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
            placeholder="Filter crypto (e.g. BTC, SOL, ETH)..."
            aria-label="Filter crypto spot pairs"
            className="w-full rounded border border-hairline border-control bg-surface px-3 py-1 text-type-xs text-ink sm:w-60"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-type-xs">
            <thead>
              <tr className="border-b border-hairline border-line text-muted">
                <th className="py-1.5 pr-3">Pair</th>
                <th className="py-1.5 pr-3">Spot Price</th>
                <th className="py-1.5 pr-3">24H</th>
                <th className="py-1.5 pr-3">7D</th>
                <th className="py-1.5 pr-3">24H Vol</th>
                <th className="py-1.5 pr-3">Spread</th>
                <th className="py-1.5 pr-3">Vol (Ann.)</th>
                <th className="py-1.5 pr-3">VPIN</th>
                <th className="py-1.5">Trend</th>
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
                    <td className="py-2 pr-3 font-semibold text-ink">
                      {a.symbol} <span className="font-sans font-normal text-muted">· {a.name}</span>
                    </td>
                    <td className="py-2 pr-3">${a.spot_price.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                    <td className={`py-2 pr-3 ${a.change_24h_pct >= 0 ? "text-accent-emerald" : "text-failed"}`}>
                      {a.change_24h_pct >= 0 ? "+" : ""}
                      {a.change_24h_pct.toFixed(2)}%
                    </td>
                    <td className={`py-2 pr-3 ${a.change_7d_pct >= 0 ? "text-accent-emerald" : "text-failed"}`}>
                      {a.change_7d_pct >= 0 ? "+" : ""}
                      {a.change_7d_pct.toFixed(2)}%
                    </td>
                    <td className="py-2 pr-3">${(a.volume_24h_usd / 1e9).toFixed(2)}B</td>
                    <td className="py-2 pr-3">{a.spread_bps.toFixed(1)} bps</td>
                    <td className="py-2 pr-3">{a.realized_vol_pct.toFixed(1)}%</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded px-1.5 py-0.5 ${
                          a.vpin >= 0.5 ? "bg-denied-surface text-denied" : "bg-verified-surface text-verified"
                        }`}
                      >
                        {a.vpin.toFixed(2)}
                      </span>
                    </td>
                    <td className="py-2">
                      <SparklineSvg points={a.series[timeframe]} positive={a.change_7d_pct >= 0} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Crypto Trend Chart */}
      <CryptoTrendChart
        symbol={activeAsset.symbol}
        timeframe={timeframe}
        prices={activeAsset.series[timeframe]}
      />

      {/* Strategy Equity + Microstructure */}
      <div className="grid gap-4 md:grid-cols-2">
        <EquityCurveChart strategyPoints={activeAsset.equity} benchmarkPoints={activeAsset.bench} />
        <MicrostructureBars ofiValues={activeAsset.ofi} vpin={activeAsset.vpin} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Replay + ML Walk-Forward */}
        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Cost-Aware Replay &amp; Walk-Forward</h2>
            <span className="font-mono text-type-xs text-muted">5 bps fee · 2 bps slip</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={runReplay}
              className="rounded border border-hairline border-control bg-surface px-3 py-1.5 text-type-xs font-medium hover:border-accent-emerald"
            >
              Run {activeAsset.symbol} Replay
            </button>
            <button
              type="button"
              onClick={runWalkForward}
              className="rounded border border-hairline border-control bg-surface px-3 py-1.5 text-type-xs font-medium hover:border-accent-champagne"
            >
              Verify ML Walk-Forward
            </button>
          </div>
          {replay && (
            <div className="rounded border border-hairline border-verified-border bg-verified-surface p-2 font-mono text-type-xs text-verified">
              Net: {replay.net_return} · MaxDD: {replay.max_drawdown} ·{" "}
              {replay.beats_baseline ? "Beats Spot Hold" : "Underperforms Spot Hold"}
            </div>
          )}
          {walkForward && (
            <div className="rounded border border-hairline border-line bg-surface p-2 font-mono text-type-xs text-ink">
              Walk-Forward: {walkForward.leakage_check} · Model: {walkForward.selected_model}
            </div>
          )}
        </div>

        {/* Live Multi-Bot Crypto War Room (SSE) */}
        <AiWarRoom
          title="Crypto Desk AI War Room (Live SSE)"
          subtitle={`Ask any question about ${activeAsset.symbol} liquidity, VPIN, or allocation and watch 4 specialist bots debate in real time.`}
          endpointPath={`/api/v1/market/war-room/stream?topic=${encodeURIComponent(activeAsset.symbol + " Spot Liquidity")}`}
          quickPrompts={[
            `Assess ${activeAsset.symbol} liquidity & VPIN risk`,
            `Should we rotate ${activeAsset.symbol} spot allocation?`,
            `Stress test ${activeAsset.symbol} spread & fee drag`,
          ]}
          token={token}
          onStart={() => onLoopStep("investigate")}
        />
      </div>

      {/* Paper Spot Execution + Order Blotter */}
      <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Spot Paper Execution &amp; Blotter</h2>
            <p className="text-type-xs text-muted">
              Simulated spot-only execution ({activeAsset.symbol}). Leverage &gt; 1x is blocked with HTTP 403.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleKillSwitch}
            className={`rounded border border-hairline px-3 py-1 text-type-xs font-mono ${
              killSwitch
                ? "border-denied-border bg-denied-surface text-denied"
                : "border-verified-border bg-verified-surface text-verified"
            }`}
          >
            {killSwitch ? "Kill Switch: ARMED" : "Spot Paper Broker: Ready"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={orderSide}
            onChange={(e) => setOrderSide(e.target.value as "buy" | "sell")}
            aria-label="Order side"
            className="rounded border border-hairline border-control bg-surface px-2.5 py-1.5 font-mono text-type-xs text-ink"
          >
            <option value="buy">BUY SPOT</option>
            <option value="sell">SELL SPOT</option>
          </select>
          <input
            type="text"
            value={notionalUsd}
            onChange={(e) => setNotionalUsd(e.target.value)}
            aria-label="Notional USD"
            className="w-32 rounded border border-hairline border-control bg-surface px-2.5 py-1.5 font-mono text-type-xs text-ink"
          />
          <button
            type="button"
            onClick={() => submitPaperOrder("1")}
            className="rounded border border-hairline border-control bg-surface px-3 py-1.5 text-type-xs font-medium hover:border-accent-emerald"
          >
            Submit {activeAsset.symbol} Spot Order
          </button>
          <button
            type="button"
            onClick={() => submitPaperOrder("5")}
            className="rounded border border-hairline border-denied-border bg-denied-surface px-3 py-1.5 text-type-xs font-medium text-denied"
          >
            Test 5x Leverage Block (403)
          </button>
        </div>

        {brokerLog && <p className="font-mono text-type-xs text-ink">{brokerLog}</p>}

        {orders.length > 0 && (
          <div className="overflow-x-auto border-t border-hairline border-line pt-2">
            <table className="w-full text-left font-mono text-type-xs">
              <thead>
                <tr className="text-muted">
                  <th className="py-1 pr-3">Order ID</th>
                  <th className="py-1 pr-3">Symbol</th>
                  <th className="py-1 pr-3">Side</th>
                  <th className="py-1 pr-3">Notional (USD)</th>
                  <th className="py-1 pr-3">Mode</th>
                  <th className="py-1">Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.order_id} className="border-t border-hairline border-line/50">
                    <td className="py-1 pr-3 text-accent-champagne">{o.order_id}</td>
                    <td className="py-1 pr-3">{o.symbol}</td>
                    <td className="py-1 pr-3 uppercase">{o.side}</td>
                    <td className="py-1 pr-3">${o.notional_usd}</td>
                    <td className="py-1 pr-3 text-muted">{o.mode}</td>
                    <td className="py-1 text-verified">{o.status}</td>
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
