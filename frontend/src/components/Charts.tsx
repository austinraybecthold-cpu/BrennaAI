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
  const [hoverMonth, setHoverMonth] = useState<number | null>(null);
  const w = 440;
  const h = 165;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 24;
  const horizon = Math.max(2, Math.min(120, months));
  const hireEnd = 1000 + hireMonthly * horizon;
  const autoEnd = 5000 + autoMonthly * horizon;
  const maxY = Math.max(hireEnd, autoEnd, 1);

  const x = (m: number) => padL + (m / horizon) * (w - padL - padR);
  const y = (v: number) => h - padB - (v / maxY) * (h - padT - padB);

  const activeM = hoverMonth ?? horizon;
  const activeHire = 1000 + hireMonthly * activeM;
  const activeAuto = 5000 + autoMonthly * activeM;

  return (
    <div className="relative rounded-2xl border border-hairline border-line bg-surface p-4 shadow-lg transition-all duration-200">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <span className="font-medium text-ink">Cumulative Cost Curve (Mo {activeM}/{horizon})</span>
        <div className="flex gap-3 font-mono tabular-nums">
          <span className="text-failed">● Hire (${activeHire.toLocaleString()})</span>
          <span className="text-accent-emerald">● Automate (${activeAuto.toLocaleString()})</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-40 w-full overflow-visible"
        role="img"
        aria-label="Break-even cost comparison chart"
        onMouseLeave={() => setHoverMonth(null)}
      >
        {[0, 0.5, 1].map((pct) => {
          const val = Math.round(maxY * pct);
          const gy = y(val);
          return (
            <g key={pct}>
              <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke="rgb(var(--color-line))" strokeOpacity="0.45" strokeDasharray="3 3" />
              <text x={padL - 6} y={gy + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                ${Math.round(val / 1000)}k
              </text>
            </g>
          );
        })}
        <line x1={x(0)} y1={y(1000)} x2={x(horizon)} y2={y(hireEnd)} stroke="rgb(var(--status-failed-ink))" strokeWidth="2.2" />
        <line x1={x(0)} y1={y(5000)} x2={x(horizon)} y2={y(autoEnd)} stroke="rgb(var(--color-emerald))" strokeWidth="2.2" />
        {hoverMonth !== null && (
          <line x1={x(hoverMonth)} y1={padT} x2={x(hoverMonth)} y2={h - padB} stroke="rgb(var(--color-champagne))" strokeDasharray="2 2" />
        )}
        {[0, Math.round(horizon * 0.25), Math.round(horizon * 0.5), Math.round(horizon * 0.75), horizon].map((m) => (
          <g key={m} onMouseEnter={() => setHoverMonth(m)} className="cursor-crosshair">
            <rect x={x(m) - 24} y={padT} width={48} height={h - padT - padB} fill="transparent" />
            <text x={x(m)} y={h - 6} textAnchor="middle" className="fill-muted font-mono text-[9px]">
              M{m}
            </text>
          </g>
        ))}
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
  const w = 460;
  const h = 170;
  const padL = 46;
  const padR = 14;
  const padT = 16;
  const padB = 24;
  const all = [...strategyPoints, ...benchmarkPoints];
  const minV = Math.min(...all, 0.985);
  const maxV = Math.max(...all, 1.02);
  const span = Math.max(0.001, maxV - minV);
  const n = Math.max(1, strategyPoints.length - 1);

  const pxAt = (i: number) => padL + (i / n) * (w - padL - padR);
  const pyAt = (v: number) => h - padB - ((v - minV) / span) * (h - padT - padB);

  const toPath = (pts: number[]) =>
    pts.map((v, i) => `${i === 0 ? "M" : "L"}${pxAt(i).toFixed(1)},${pyAt(v).toFixed(1)}`).join(" ");

  const activeIdx = hoverIdx !== null ? hoverIdx : strategyPoints.length - 1;
  const stratRet = ((strategyPoints[activeIdx] - 1) * 100).toFixed(2);
  const benchRet = ((benchmarkPoints[activeIdx] - 1) * 100).toFixed(2);

  return (
    <div className="relative rounded-2xl border border-hairline border-line bg-surface p-4 shadow-lg transition-all duration-200">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <span className="font-medium text-ink">Net Equity Curve vs. Spot Hold (T{activeIdx + 1})</span>
        <div className="flex gap-3 font-mono tabular-nums">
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
        className="h-40 w-full"
        role="img"
        aria-label="Crypto strategy equity curve"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[minV, (minV + maxV) / 2, maxV].map((val, idx) => {
          const gy = pyAt(val);
          return (
            <g key={idx}>
              <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke="rgb(var(--color-line))" strokeOpacity="0.45" strokeDasharray="3 3" />
              <text x={padL - 6} y={gy + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                {((val - 1) * 100).toFixed(1)}%
              </text>
            </g>
          );
        })}
        <path d={toPath(benchmarkPoints)} fill="none" stroke="rgb(var(--color-muted))" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d={toPath(strategyPoints)} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.3" />
        {hoverIdx !== null && (
          <line x1={pxAt(hoverIdx)} y1={padT} x2={pxAt(hoverIdx)} y2={h - padB} stroke="rgb(var(--color-champagne))" strokeDasharray="2 2" />
        )}
        {strategyPoints.map((v, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} className="cursor-crosshair">
            <rect x={pxAt(i) - 20} y={padT} width={40} height={h - padT - padB} fill="transparent" />
            <circle cx={pxAt(i)} cy={pyAt(v)} r={activeIdx === i ? 4 : 2.3} fill="rgb(var(--color-emerald))" />
            <text x={pxAt(i)} y={h - 6} textAnchor="middle" className="fill-muted font-mono text-[9px]">
              T{i + 1}
            </text>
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
  const w = 620;
  const h = 210;
  const padL = 62;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const minP = Math.min(...prices) * 0.992;
  const maxP = Math.max(...prices) * 1.008;
  const span = Math.max(0.0001, maxP - minP);
  const n = Math.max(1, prices.length - 1);

  const sma = prices.map((_, idx) => {
    const start = Math.max(0, idx - 2);
    const slice = prices.slice(start, idx + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });

  const volumes = prices.map((p, i) => {
    const prev = prices[Math.max(0, i - 1)];
    return Math.abs(p - prev) / Math.max(prev, 1) + 0.012;
  });
  const maxVol = Math.max(...volumes, 0.02);

  const px = (i: number) => padL + (i / n) * (w - padL - padR);
  const py = (v: number) => h - padB - ((v - minP) / span) * (h - padT - padB);

  const pricePath = prices.map((v, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(" ");
  const smaPath = sma.map((v, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(" ");
  const areaPath = `${pricePath} L${px(n).toFixed(1)},${(h - padB).toFixed(1)} L${px(0).toFixed(1)},${(h - padB).toFixed(1)} Z`;

  const idx = hoverIdx !== null ? hoverIdx : prices.length - 1;
  const activePrice = prices[idx];
  const basePrice = prices[0] || 1;
  const deltaPct = ((activePrice - basePrice) / basePrice) * 100;
  const positive = deltaPct >= 0;

  return (
    <div className="relative rounded-2xl border border-hairline border-line bg-surface p-5 shadow-lg transition-all duration-200">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-semibold text-ink">
            {symbol} Spot Trend ({timeframe})
          </span>
          <span className="font-mono text-type-sm font-semibold tabular-nums text-ink">
            ${activePrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </span>
          <span
            className={`rounded border border-hairline px-1.5 py-0.5 font-mono tabular-nums ${
              positive
                ? "border-verified-border bg-verified-surface text-verified"
                : "border-denied-border bg-denied-surface text-denied"
            }`}
          >
            {positive ? "+" : ""}
            {deltaPct.toFixed(2)}%
          </span>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-muted tabular-nums">
          <span className="text-accent-emerald">─ Spot Price</span>
          <span className="text-accent-champagne">┈ 3-Pt SMA (${sma[idx].toLocaleString(undefined, { maximumFractionDigits: 2 })})</span>
          <span>▮ Relative Volume</span>
        </div>
      </div>

      {hoverIdx !== null && (
        <div className="mb-2 flex flex-wrap items-center gap-4 rounded border border-hairline border-accent-champagne/50 bg-raised px-3 py-1.5 font-mono text-type-xs tabular-nums">
          <span className="text-accent-champagne">Bar P{hoverIdx + 1}</span>
          <span className="text-ink">Spot: ${activePrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          <span className="text-muted">SMA: ${sma[hoverIdx].toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          <span className={positive ? "text-accent-emerald" : "text-failed"}>
            Period Delta: {positive ? "+" : ""}
            {deltaPct.toFixed(2)}%
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-48 w-full"
        role="img"
        aria-label={`${symbol} ${timeframe} spot price trend chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[minP, (minP + maxP) / 2, maxP].map((val, gIdx) => {
          const gy = py(val);
          return (
            <g key={gIdx}>
              <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke="rgb(var(--color-line))" strokeOpacity="0.45" strokeDasharray="3 3" />
              <text x={padL - 8} y={gy + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                ${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(2)}
              </text>
            </g>
          );
        })}

        {volumes.map((vol, i) => {
          const barH = Math.max(4, (vol / maxVol) * 26);
          return (
            <rect
              key={`v-${i}`}
              x={px(i) - 8}
              y={h - padB - barH}
              width={16}
              height={barH}
              rx={2}
              fill="rgb(var(--color-emerald))"
              fillOpacity={idx === i ? 0.35 : 0.16}
            />
          );
        })}

        <path d={areaPath} fill="rgb(var(--color-emerald))" fillOpacity="0.08" />
        <path d={smaPath} fill="none" stroke="rgb(var(--color-champagne))" strokeWidth="1.5" strokeDasharray="3 3" />
        <path d={pricePath} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.4" />
        {hoverIdx !== null && (
          <line x1={px(hoverIdx)} y1={padT} x2={px(hoverIdx)} y2={h - padB} stroke="rgb(var(--color-champagne))" strokeDasharray="2 2" />
        )}
        {prices.map((v, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} className="cursor-crosshair">
            <rect x={px(i) - 28} y={padT} width={56} height={h - padT - padB} fill="transparent" />
            <circle
              cx={px(i)}
              cy={py(v)}
              r={idx === i ? 4.5 : 2.4}
              fill={idx === i ? "rgb(var(--color-champagne))" : "rgb(var(--color-emerald))"}
            />
            <text x={px(i)} y={h - 8} textAnchor="middle" className="fill-muted font-mono text-[9px]">
              P{i + 1}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function VpinGauge({ vpin }: { vpin: number }) {
  const pct = Math.min(100, Math.max(0, Math.round(vpin * 100)));
  const regime = vpin >= 0.5 ? "Elevated Flow Toxicity" : vpin >= 0.35 ? "Balanced Liquidity" : "Clean Institutional Flow";
  return (
    <div className="rounded border border-hairline border-line bg-surface p-3 space-y-2">
      <div className="flex items-center justify-between text-type-xs">
        <span className="font-medium text-ink">VPIN Toxicity Gauge</span>
        <span className={`font-mono ${vpin >= 0.5 ? "text-failed" : "text-accent-emerald"}`}>
          {vpin.toFixed(2)} · {regime}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded bg-raised">
        <div
          className={`h-2.5 transition-all duration-300 ${vpin >= 0.5 ? "bg-failed" : "bg-accent-emerald"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function VaultAllocationChart({
  operating,
  escrow,
  reserve,
}: {
  operating: number;
  escrow: number;
  reserve: number;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const total = Math.max(1, operating + escrow + reserve);
  const vaults = [
    { name: "Operating Vault", amount: operating, pct: (operating / total) * 100, color: "bg-accent-emerald" },
    { name: "Reserve Buffer", amount: reserve, pct: (reserve / total) * 100, color: "bg-accent-champagne" },
    { name: "Milestone Escrow Liability", amount: escrow, pct: (escrow / total) * 100, color: "bg-pending" },
  ];

  return (
    <div className="rounded-2xl border border-hairline border-line bg-surface p-4 shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <span className="font-semibold text-ink">Segregated Vault Capital Distribution</span>
        <span className="font-mono text-muted tabular-nums">Total: {total.toLocaleString()} TEST_USDC_6DEC</span>
      </div>
      <div className="flex h-4 w-full overflow-hidden rounded border border-hairline border-line bg-raised">
        {vaults.map((v) => (
          <div
            key={v.name}
            onMouseEnter={() => setSelected(v.name)}
            onMouseLeave={() => setSelected(null)}
            className={`${v.color} cursor-pointer transition-opacity hover:opacity-90`}
            style={{ width: `${Math.max(2, v.pct)}%` }}
            title={`${v.name}: ${v.amount.toLocaleString()} USDC (${v.pct.toFixed(1)}%)`}
          />
        ))}
      </div>
      <div className="grid gap-2 text-type-xs sm:grid-cols-3">
        {vaults.map((v) => (
          <div
            key={v.name}
            className={`rounded border border-hairline p-2 font-mono tabular-nums ${
              selected === v.name ? "border-accent-champagne bg-raised" : "border-line bg-canvas/40"
            }`}
          >
            <div className="font-sans text-muted">{v.name}</div>
            <div className="mt-0.5 font-semibold text-ink">
              {v.amount.toLocaleString()} USDC ({v.pct.toFixed(1)}%)
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DepegStressChart({ scenario }: { scenario: "depeg" | "settlement_delay" | "rpc_outage" }) {
  const curves = {
    depeg: {
      title: "Stablecoin Peg Shock & Circuit-Breaker Hold ($1.00 → $0.87 → $1.00)",
      points: [1.0, 0.99, 0.94, 0.87, 0.89, 0.96, 1.0],
      unit: "$",
    },
    settlement_delay: {
      title: "Confirmation Latency Spike & Observation Deadline (Seconds)",
      points: [30, 45, 420, 14400, 3200, 180, 35],
      unit: "s",
    },
    rpc_outage: {
      title: "Primary RPC Failure → Automatic Fallback Failover (Success %)",
      points: [100, 0, 0, 100, 100, 100, 100],
      unit: "%",
    },
  }[scenario];

  const w = 540;
  const h = 130;
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const minV = Math.min(...curves.points);
  const maxV = Math.max(...curves.points);
  const span = Math.max(0.01, maxV - minV);
  const n = Math.max(1, curves.points.length - 1);
  const px = (i: number) => padL + (i / n) * (w - padL - padR);
  const py = (v: number) => h - padB - ((v - minV) / span) * (h - padT - padB);
  const path = curves.points.map((v, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(" ");

  return (
    <div className="rounded border border-hairline border-line bg-surface p-3 space-y-2">
      <div className="text-type-xs font-medium text-ink">{curves.title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full" role="img" aria-label={curves.title}>
        <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="rgb(var(--color-line))" />
        <path d={path} fill="none" stroke="rgb(var(--color-champagne))" strokeWidth="2.2" />
        {curves.points.map((v, i) => (
          <g key={i}>
            <circle cx={px(i)} cy={py(v)} r="3" fill="rgb(var(--color-emerald))" />
            <text x={px(i)} y={h - 6} textAnchor="middle" className="fill-muted font-mono text-[9px]">
              T{i + 1}
            </text>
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
    <div className="rounded-2xl border border-hairline border-line bg-surface p-4 shadow-lg space-y-2.5">
      <div className="flex items-center justify-between text-type-xs">
        <span className="font-medium text-ink">Order Flow Imbalance (OFI)</span>
        <span className="font-mono text-accent-champagne">VPIN: {vpin.toFixed(2)}</span>
      </div>
      <div className="space-y-1.5">
        {ofiValues.map((val, idx) => {
          const pct = Math.min(100, Math.round((Math.abs(val) / maxAbs) * 100));
          const pos = val >= 0;
          return (
            <div key={idx} className="flex items-center gap-2 font-mono text-type-xs tabular-nums">
              <span className="w-8 text-muted">T{idx + 1}</span>
              <div className="h-2.5 flex-1 rounded bg-raised">
                <div className={`h-2.5 rounded ${pos ? "bg-accent-emerald" : "bg-failed"}`} style={{ width: `${pct}%` }} />
              </div>
              <span className={`w-14 text-right ${pos ? "text-accent-emerald" : "text-failed"}`}>
                {pos ? `+${val.toFixed(2)}` : val.toFixed(2)}
              </span>
            </div>
          );
        })}
      </div>
      <VpinGauge vpin={vpin} />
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
          const isSpof = node.id === spofNode;
          const isBlocked = spofIdx >= 0 && i > spofIdx;
          const stroke = isSpof
            ? "rgb(var(--status-failed-ink))"
            : isBlocked
              ? "rgb(var(--status-denied-ink))"
              : "rgb(var(--color-emerald))";
          return (
            <g key={node.id}>
              {i < nodes.length - 1 && (
                <line
                  x1={node.x + 74}
                  y1={38}
                  x2={nodes[i + 1].x - 4}
                  y2={38}
                  stroke={isSpof || isBlocked ? "rgb(var(--status-failed-ink))" : "rgb(var(--color-line))"}
                  strokeWidth="2"
                />
              )}
              <rect
                x={node.x}
                y={18}
                width={72}
                height={38}
                rx={6}
                fill="rgb(var(--color-raised))"
                stroke={stroke}
                strokeWidth="1.6"
              />
              <text x={node.x + 36} y={41} textAnchor="middle" fill="rgb(var(--color-ink))" fontSize="11" fontFamily="monospace">
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
