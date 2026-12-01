"use client";

import { useState } from "react";
import { publicSiteCopy } from "../content/publicSiteCopy";
import { API_BASE, apiFetch } from "../lib/api";

interface Props {
  token: string | null;
  onLoopStep: (step: string) => void;
}

export function MarketWorkspace({ token, onLoopStep }: Props) {
  const [killSwitch, setKillSwitch] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<"BTC-USD" | "ETH-USD">("BTC-USD");
  const [replay, setReplay] = useState<{ net_return: string; max_drawdown: string; beats_baseline: boolean } | null>(null);
  const [warRoom, setWarRoom] = useState<{ role: string; content: string }[]>([]);
  const [brokerLog, setBrokerLog] = useState<string | null>(null);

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
    const res = await fetch(`${API_BASE}/api/v1/market/war-room/stream?topic=${selectedSymbol}`, {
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
      setBrokerLog(res.data.kill_switch_active ? "Kill switch ARMED: paper orders halted." : "Paper broker armed.");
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
      setBrokerLog(`Filled simulated order ${res.data.order_id} (${res.data.status}).`);
    } else {
      setBrokerLog(`Rejected (HTTP ${res.status}): ${res.error}`);
    }
  }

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
          onClick={toggleKillSwitch}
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
        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-type-sm font-semibold">Cost-Aware Replay Lab</h2>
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
          <button
            type="button"
            onClick={runReplay}
            className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1 text-type-xs text-accent-emerald"
          >
            Run Replay (7 bps cost)
          </button>
          {replay && (
            <div className="rounded border border-hairline border-line bg-surface p-2.5 font-mono text-type-xs">
              Net: {replay.net_return} · MaxDD: {replay.max_drawdown} ·{" "}
              <span className="text-accent-emerald">{replay.beats_baseline ? "Beats Baseline" : "Below Baseline"}</span>
            </div>
          )}
        </div>

        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <h2 className="text-type-sm font-semibold">War Room (4-Role SSE)</h2>
          <button
            type="button"
            onClick={streamWarRoom}
            className="rounded border border-hairline border-accent-emerald bg-surface px-3 py-1 text-type-xs text-accent-emerald"
          >
            Stream {selectedSymbol} Debate
          </button>
          {warRoom.length > 0 && (
            <ul className="space-y-1 text-type-xs text-muted">
              {warRoom.map((t) => (
                <li key={t.role}>
                  <span className="font-mono text-ink">{t.role}:</span> {t.content}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded border border-hairline border-line bg-raised p-4 space-y-3">
          <h2 className="text-type-sm font-semibold">Paper Broker Controls</h2>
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
              Test 2x Leverage (Expected 403)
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
