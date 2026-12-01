"use client";

import { useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { API_BASE, apiFetch } from "../lib/api";
import { EquityCurveChart, MicrostructureBars } from "./Charts";

interface Props {
  token: string | null;
  onLoopStep: (step: string) => void;
}

const CRYPTO_MICROSTRUCTURE: Record<"BTC-USD" | "ETH-USD", { ofi: number[]; vpin: number; equity: number[]; bench: number[] }> = {
  "BTC-USD": {
    ofi: [0.3, 0.9, 0.45, 1.1],
    vpin: 0.25,
    equity: [1.0, 1.008, 1.014, 1.021, 1.0185],
    bench: [1.0, 1.004, 1.007, 1.009, 1.01],
  },
  "ETH-USD": {
    ofi: [-2.0, -7.0, 1.5, -1.2],
    vpin: 0.5,
    equity: [1.0, 0.996, 1.004, 1.011, 1.015],
    bench: [1.0, 0.995, 0.999, 1.003, 1.004],
  },
};

export function MarketWorkspace({ token, onLoopStep }: Props) {
  const [killSwitch, setKillSwitch] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<"BTC-USD" | "ETH-USD">("BTC-USD");
  const [replay, setReplay] = useState<{ net_return: string; max_drawdown: string; beats_baseline: boolean } | null>(null);
  const [warRoom, setWarRoom] = useState<{ role: string; content: string }[]>([]);
  const [brokerLog, setBrokerLog] = useState<string | null>(null);

  const cryptoData = CRYPTO_MICROSTRUCTURE[selectedSymbol];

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

  async function streamWarRoom() {
    onLoopStep("investigate");
    setWarRoom([]);
    const res = await fetch(`${API_BASE}/api/v1/market/war-room/stream?topic=${selectedSymbol}%20Spot%20Liquidity`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    const text = await res.text();
    const lines = text
      .split("\n")
      .filter((l) => l.startsWith("data: "))
      .map((l) => JSON.parse(l.slice(6)) as { role: string; content: string });
    setWarRoom(lines);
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
    const res = await apiFetch<{ order_id: string; status: string }>(
      "/api/v1/market/paper-broker/orders",
      {
        method: "POST",
        body: JSON.stringify({ symbol: selectedSymbol, side: "buy", notional_usd: "1000.00", leverage }),
      },
      token,
    );
    if (res.ok && res.data) {
      onLoopStep("independently verify");
      setBrokerLog(`Filled simulated ${selectedSymbol} spot order ${res.data.order_id} (${res.data.status}).`);
    } else {
      setBrokerLog(`Rejected (HTTP ${res.status}): ${res.error}`);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline border-line pb-3">
        <div>
          <p className="text-type-xs uppercase tracking-wider text-accent-champagne">
            Crypto Spot Research &amp; Simulation · BTC-USD &amp; ETH-USD · No Derivatives / No Leverage
          </p>
          <p className="mt-1 text-type-sm text-muted">
            {publicSiteCopy.products.marketIntelligence.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["BTC-USD", "ETH-USD"] as const).map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => setSelectedSymbol(sym)}
              className={`rounded border border-hairline px-2.5 py-1 font-mono text-type-xs ${
                selectedSymbol === sym ? "border-accent-emerald bg-raised text-ink" : "border-line text-muted"
              }`}
            >
              {sym}
            </button>
          ))}
          <button
            type="button"
            onClick={toggleKillSwitch}
            className={`rounded border border-hairline px-3 py-1 text-type-xs font-medium transition ${
              killSwitch
                ? "border-failed-border bg-failed-surface text-failed"
                : "border-verified-border bg-verified-surface text-verified"
            }`}
          >
            {killSwitch ? "Kill Switch: ARMED" : "Spot Paper Broker: Ready"}
          </button>
        </div>
      </div>

      {/* Institutional Crypto Charts Row */}
      <div className="grid gap-4 md:grid-cols-2">
        <EquityCurveChart strategyPoints={cryptoData.equity} benchmarkPoints={cryptoData.bench} />
        <MicrostructureBars ofiValues={cryptoData.ofi} vpin={cryptoData.vpin} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <h2 className="text-type-sm font-semibold">Cost-Aware Replay Lab</h2>
          <p className="text-type-xs text-muted">Models 5 bps exchange fee + 2 bps slippage per one-way turnover.</p>
          <button
            type="button"
            onClick={runReplay}
            className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1 text-type-xs text-accent-emerald"
          >
            Run {selectedSymbol} Replay
          </button>
          {replay && (
            <div className="rounded border border-hairline border-line bg-surface p-2.5 font-mono text-type-xs">
              Net: {replay.net_return} · MaxDD: {replay.max_drawdown} ·{" "}
              <span className="text-accent-emerald">{replay.beats_baseline ? "Beats Spot Hold" : "Baseline Kept"}</span>
            </div>
          )}
        </div>

        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <h2 className="text-type-sm font-semibold">Crypto Desk War Room (SSE)</h2>
          <button
            type="button"
            onClick={streamWarRoom}
            className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1 text-type-xs text-accent-emerald"
          >
            Stream {selectedSymbol} Debate
          </button>
          {warRoom.length > 0 && (
            <ul className="space-y-1.5 text-type-xs text-muted">
              {warRoom.map((t) => (
                <li key={t.role} className="rounded border border-hairline border-line bg-surface p-2">
                  <span className="font-mono font-semibold text-ink">{t.role}:</span> {t.content}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <h2 className="text-type-sm font-semibold">Spot Paper Execution</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => submitPaperOrder("1")}
              className="rounded border border-hairline border-accent-emerald bg-surface px-2.5 py-1 text-type-xs text-accent-emerald"
            >
              Submit $1,000 Paper Spot
            </button>
            <button
              type="button"
              onClick={() => submitPaperOrder("2")}
              className="rounded border border-hairline border-failed-border bg-surface px-2.5 py-1 text-type-xs text-failed"
            >
              Test 2x Leverage (Blocked)
            </button>
          </div>
          {brokerLog && (
            <div className="rounded border border-hairline border-line bg-surface p-2.5 font-mono text-type-xs text-ink">
              {brokerLog}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
