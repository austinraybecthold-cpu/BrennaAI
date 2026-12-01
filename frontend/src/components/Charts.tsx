"use client";

import { useState } from "react";

export function BreakEvenChart({
  months,
  hireMonthly,
  autoMonthly,
}: {
  months: number;
  hireMonthly: number;
  autoMonthly: number;
}) {
  const w = 420;
  const h = 150;
  const pad = 24;
  const horizon = Math.max(2, Math.min(120, months));
  const hireEnd = 1000 + hireMonthly * horizon;
  const autoEnd = 5000 + autoMonthly * horizon;
  const maxY = Math.max(hireEnd, autoEnd, 1);

  const x = (m: number) => pad + ((m / horizon) * (w - pad * 2));
  const y = (v: number) => h - pad - ((v / maxY) * (h - pad * 2));

  return (
    <div className="rounded border border-hairline border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between text-type-xs">
        <span className="font-medium text-ink">Cumulative Cost Curve ({horizon} mo)</span>
        <div className="flex gap-3 font-mono">
          <span className="text-failed">● Hire (${hireEnd.toLocaleString()})</span>
          <span className="text-accent-emerald">● Automate (${autoEnd.toLocaleString()})</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full overflow-visible" role="img" aria-label="Break-even cost comparison chart">
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="rgb(var(--color-line))" strokeWidth="1" />
        <line x1={pad} y1={pad} x2={pad} y2={h - pad} stroke="rgb(var(--color-line))" strokeWidth="1" />
        <line
          x1={x(0)}
          y1={y(1000)}
          x2={x(horizon)}
          y2={y(hireEnd)}
          stroke="rgb(var(--status-failed-ink))"
          strokeWidth="2"
        />
        <line
          x1={x(0)}
          y1={y(5000)}
          x2={x(horizon)}
          y2={y(autoEnd)}
          stroke="rgb(var(--color-emerald))"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

export function EquityCurveChart({
  strategyPoints,
  benchmarkPoints,
}: {
  strategyPoints: number[];
  benchmarkPoints: number[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 440;
  const h = 150;
  const pad = 20;
  const all = [...strategyPoints, ...benchmarkPoints];
  const minV = Math.min(...all, 0.98);
  const maxV = Math.max(...all, 1.02);
  const span = Math.max(0.001, maxV - minV);
  const n = Math.max(1, strategyPoints.length - 1);

  const pxAt = (i: number) => pad + (i / n) * (w - pad * 2);
  const pyAt = (v: number) => h - pad - ((v - minV) / span) * (h - pad * 2);

  const toPath = (pts: number[]) =>
    pts
      .map((v, i) => `${i === 0 ? "M" : "L"}${pxAt(i).toFixed(1)},${pyAt(v).toFixed(1)}`)
      .join(" ");

  const activeIdx = hoverIdx !== null ? hoverIdx : strategyPoints.length - 1;
  const stratRet = ((strategyPoints[activeIdx] - 1) * 100).toFixed(2);
  const benchRet = ((benchmarkPoints[activeIdx] - 1) * 100).toFixed(2);

  return (
    <div className="rounded border border-hairline border-line bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <span className="font-medium text-ink">Net Equity Curve vs. Spot Benchmark</span>
        <div className="flex gap-3 font-mono">
          <span className="text-accent-emerald">
            ─ Strategy ({Number(stratRet) >= 0 ? "+" : ""}
            {stratRet}%)
          </span>
          <span className="text-muted">
            ─ Spot Hold ({Number(benchRet) >= 0 ? "+" : ""}
            {benchRet}%)
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-36 w-full"
        role="img"
        aria-label="Crypto strategy equity curve"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="rgb(var(--color-line))" strokeWidth="1" />
        <path d={toPath(benchmarkPoints)} fill="none" stroke="rgb(var(--color-muted))" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d={toPath(strategyPoints)} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.2" />
        {hoverIdx !== null && (
          <line
            x1={pxAt(hoverIdx)}
            y1={pad}
            x2={pxAt(hoverIdx)}
            y2={h - pad}
            stroke="rgb(var(--color-champagne))"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
        {strategyPoints.map((v, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} className="cursor-crosshair">
            <rect x={pxAt(i) - 18} y={pad} width={36} height={h - pad * 2} fill="transparent" />
            <circle
              cx={pxAt(i)}
              cy={pyAt(v)}
              r={activeIdx === i ? 4 : 2.2}
              fill="rgb(var(--color-emerald))"
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function CryptoTrendChart({
  symbol,
  timeframe,
  prices,
}: {
  symbol: string;
  timeframe: string;
  prices: number[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 560;
  const h = 175;
  const pad = 22;
  const minP = Math.min(...prices) * 0.992;
  const maxP = Math.max(...prices) * 1.008;
  const span = Math.max(0.0001, maxP - minP);
  const n = Math.max(1, prices.length - 1);

  const sma = prices.map((_, idx) => {
    const start = Math.max(0, idx - 2);
    const slice = prices.slice(start, idx + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });

  const px = (i: number) => pad + (i / n) * (w - pad * 2);
  const py = (v: number) => h - pad - ((v - minP) / span) * (h - pad * 2);

  const pricePath = prices
    .map((v, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}`)
    .join(" ");
  const smaPath = sma
    .map((v, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}`)
    .join(" ");
  const areaPath = `${pricePath} L${px(n).toFixed(1)},${(h - pad).toFixed(1)} L${px(0).toFixed(1)},${(h - pad).toFixed(1)} Z`;

  const idx = hoverIdx !== null ? hoverIdx : prices.length - 1;
  const activePrice = prices[idx];
  const basePrice = prices[0] || 1;
  const deltaPct = ((activePrice - basePrice) / basePrice) * 100;
  const positive = deltaPct >= 0;

  return (
    <div className="rounded border border-hairline border-line bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-ink">
            {symbol} Spot Trend ({timeframe})
          </span>
          <span className="font-mono text-ink">
            ${activePrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </span>
          <span className={`font-mono ${positive ? "text-accent-emerald" : "text-failed"}`}>
            {positive ? "+" : ""}
            {deltaPct.toFixed(2)}%
          </span>
        </div>
        <div className="flex gap-3 font-mono text-muted">
          <span className="text-accent-emerald">─ Spot Price</span>
          <span className="text-accent-champagne">┈ 3-Pt SMA (${sma[idx].toLocaleString(undefined, { maximumFractionDigits: 2 })})</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-44 w-full"
        role="img"
        aria-label={`${symbol} ${timeframe} spot price trend chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="rgb(var(--color-line))" strokeWidth="1" />
        <path d={areaPath} fill="rgb(var(--color-emerald))" fillOpacity="0.09" />
        <path d={smaPath} fill="none" stroke="rgb(var(--color-champagne))" strokeWidth="1.5" strokeDasharray="3 3" />
        <path d={pricePath} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.4" />
        {hoverIdx !== null && (
          <line
            x1={px(hoverIdx)}
            y1={pad}
            x2={px(hoverIdx)}
            y2={h - pad}
            stroke="rgb(var(--color-champagne))"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
        {prices.map((v, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} className="cursor-crosshair">
            <rect x={px(i) - 24} y={pad} width={48} height={h - pad * 2} fill="transparent" />
            <circle
              cx={px(i)}
              cy={py(v)}
              r={idx === i ? 4.2 : 2.3}
              fill={idx === i ? "rgb(var(--color-champagne))" : "rgb(var(--color-emerald))"}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function SparklineSvg({ points, positive }: { points: number[]; positive: boolean }) {
  const w = 72;
  const h = 22;
  const pad = 2;
  const minV = Math.min(...points);
  const maxV = Math.max(...points);
  const span = Math.max(0.0001, maxV - minV);
  const n = Math.max(1, points.length - 1);
  const d = points
    .map((v, i) => {
      const x = pad + (i / n) * (w - pad * 2);
      const y = h - pad - ((v - minV) / span) * (h - pad * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-5 w-16" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={positive ? "rgb(var(--color-emerald))" : "rgb(var(--status-failed-ink))"}
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function MicrostructureBars({
  ofiValues,
  vpin,
}: {
  ofiValues: number[];
  vpin: number;
}) {
  const maxAbs = Math.max(1, ...ofiValues.map((v) => Math.abs(v)));
  return (
    <div className="rounded border border-hairline border-line bg-surface p-3 space-y-2">
      <div className="flex items-center justify-between text-type-xs">
        <span className="font-medium text-ink">Order Flow Imbalance (OFI)</span>
        <span className="font-mono text-accent-champagne">VPIN: {vpin.toFixed(2)}</span>
      </div>
      <div className="space-y-1.5">
        {ofiValues.map((val, idx) => {
          const pct = Math.min(100, Math.round((Math.abs(val) / maxAbs) * 100));
          const pos = val >= 0;
          return (
            <div key={idx} className="flex items-center gap-2 font-mono text-type-xs">
              <span className="w-10 text-muted">T{idx + 1}</span>
              <div className="h-2.5 flex-1 rounded bg-raised">
                <div
                  className={`h-2.5 rounded ${pos ? "bg-accent-emerald" : "bg-failed"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className={`w-14 text-right ${pos ? "text-accent-emerald" : "text-failed"}`}>
                {pos ? `+${val.toFixed(2)}` : val.toFixed(2)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContinuityGraphSvg({ spofNode }: { spofNode: string | null }) {
  const nodes = [
    { id: "intake", label: "Intake", x: 30 },
    { id: "authorize", label: "Authorize", x: 145 },
    { id: "dispatch", label: "Dispatch", x: 260 },
    { id: "verify", label: "Verify", x: 375 },
  ];
  const spofIdx = nodes.findIndex((n) => n.id === spofNode);

  return (
    <div className="rounded border border-hairline border-line bg-surface p-3">
      <div className="mb-2 text-type-xs font-medium text-ink">Process Dependency &amp; SPOF Map</div>
      <svg viewBox="0 0 470 76" className="h-20 w-full" role="img" aria-label="Continuity Twin process graph">
        {nodes.map((node, i) => {
          const isBlocked = spofIdx >= 0 && i >= spofIdx;
          const isSpof = node.id === spofNode;
          return (
            <g key={node.id}>
              {i < nodes.length - 1 && (
                <line
                  x1={node.x + 82}
                  y1={36}
                  x2={nodes[i + 1].x}
                  y2={36}
                  stroke={isBlocked ? "rgb(var(--status-failed-ink))" : "rgb(var(--color-line))"}
                  strokeWidth="2"
                />
              )}
              <rect
                x={node.x}
                y={16}
                width={82}
                height={40}
                rx={4}
                fill={isSpof ? "rgb(var(--status-failed-bg))" : "rgb(var(--color-raised))"}
                stroke={isBlocked ? "rgb(var(--status-failed-border))" : "rgb(var(--color-line))"}
                strokeWidth="1.5"
              />
              <text
                x={node.x + 41}
                y={40}
                textAnchor="middle"
                fontSize="11"
                fill={isSpof ? "rgb(var(--status-failed-ink))" : "rgb(var(--color-ink))"}
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
