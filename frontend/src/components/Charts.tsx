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
  const w = 460;
  const h = 175;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const horizon = Math.max(2, Math.min(120, months));
  const hireEnd = 1000 + hireMonthly * horizon;
  const autoEnd = 5000 + autoMonthly * horizon;
  const maxY = Math.max(hireEnd, autoEnd, 1);

  const x = (m: number) => padL + (m / horizon) * (w - padL - padR);
  const y = (v: number) => h - padB - (v / maxY) * (h - padT - padB);

  const activeM = hoverMonth ?? horizon;
  const activeHire = 1000 + hireMonthly * activeM;
  const activeAuto = 5000 + autoMonthly * activeM;
  const autoArea = `M${x(0)},${y(5000)} L${x(horizon)},${y(autoEnd)} L${x(horizon)},${h - padB} L${x(0)},${h - padB} Z`;

  return (
    <div className="card-specular relative rounded-2xl border border-hairline border-line bg-surface/95 p-5 transition-all duration-200">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <span className="font-semibold text-ink">Cumulative Cost Curve (Month {activeM} of {horizon})</span>
        <div className="flex gap-4 font-mono tabular-nums">
          <span className="text-failed">● Headcount (${activeHire.toLocaleString()})</span>
          <span className="text-accent-emerald">● Automation (${activeAuto.toLocaleString()})</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-44 w-full overflow-visible"
        role="img"
        aria-label="Break-even cost comparison chart"
        onMouseLeave={() => setHoverMonth(null)}
      >
        <defs>
          <linearGradient id="breakevenAutoGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.24" />
            <stop offset="100%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((pct) => {
          const val = Math.round(maxY * pct);
          const gy = y(val);
          return (
            <g key={pct}>
              <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke="rgb(var(--color-line))" strokeOpacity="0.4" strokeDasharray="3 3" />
              <text x={padL - 8} y={gy + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                ${Math.round(val / 1000)}k
              </text>
            </g>
          );
        })}
        <path d={autoArea} fill="url(#breakevenAutoGrad)" />
        <line x1={x(0)} y1={y(1000)} x2={x(horizon)} y2={y(hireEnd)} stroke="rgb(var(--status-failed-ink))" strokeWidth="2.2" strokeDasharray="5 3" />
        <line x1={x(0)} y1={y(5000)} x2={x(horizon)} y2={y(autoEnd)} stroke="rgb(var(--color-emerald))" strokeWidth="2.6" />
        {hoverMonth !== null && (
          <line x1={x(hoverMonth)} y1={padT} x2={x(hoverMonth)} y2={h - padB} stroke="rgb(var(--color-champagne))" strokeDasharray="2 2" />
        )}
        {[0, Math.round(horizon * 0.25), Math.round(horizon * 0.5), Math.round(horizon * 0.75), horizon].map((m) => (
          <g key={m} onMouseEnter={() => setHoverMonth(m)} className="cursor-crosshair">
            <rect x={x(m) - 24} y={padT} width={48} height={h - padT - padB} fill="transparent" />
            <circle cx={x(m)} cy={y(5000 + autoMonthly * m)} r={activeM === m ? 4 : 2.5} fill="rgb(var(--color-emerald))" />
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
  const h = 175;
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

  const stratPath = strategyPoints.map((v, i) => `${i === 0 ? "M" : "L"}${pxAt(i).toFixed(1)},${pyAt(v).toFixed(1)}`).join(" ");
  const benchPath = benchmarkPoints.map((v, i) => `${i === 0 ? "M" : "L"}${pxAt(i).toFixed(1)},${pyAt(v).toFixed(1)}`).join(" ");
  const areaPath = `${stratPath} L${pxAt(n).toFixed(1)},${(h - padB).toFixed(1)} L${pxAt(0).toFixed(1)},${(h - padB).toFixed(1)} Z`;

  const activeIdx = hoverIdx !== null ? hoverIdx : strategyPoints.length - 1;
  const stratRet = ((strategyPoints[activeIdx] - 1) * 100).toFixed(2);
  const benchRet = ((benchmarkPoints[activeIdx] - 1) * 100).toFixed(2);

  return (
    <div className="card-specular relative rounded-2xl border border-hairline border-line bg-surface/95 p-5 transition-all duration-200">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <span className="font-semibold text-ink">Net Strategy vs. Spot Benchmark</span>
        <div className="flex gap-3 font-mono tabular-nums">
          <span className="text-accent-emerald">
            ● Strategy ({Number(stratRet) >= 0 ? "+" : ""}
            {stratRet}%)
          </span>
          <span className="text-muted">
            ┈ Hold ({Number(benchRet) >= 0 ? "+" : ""}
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
        <defs>
          <linearGradient id="equityGlowGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.28" />
            <stop offset="100%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {[minV, (minV + maxV) / 2, maxV].map((val, idx) => {
          const gy = pyAt(val);
          return (
            <g key={idx}>
              <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke="rgb(var(--color-line))" strokeOpacity="0.4" strokeDasharray="3 3" />
              <text x={padL - 6} y={gy + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                {((val - 1) * 100).toFixed(1)}%
              </text>
            </g>
          );
        })}
        <path d={areaPath} fill="url(#equityGlowGrad)" />
        <path d={benchPath} fill="none" stroke="rgb(var(--color-muted))" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d={stratPath} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.5" />
        {hoverIdx !== null && (
          <line x1={pxAt(hoverIdx)} y1={padT} x2={pxAt(hoverIdx)} y2={h - padB} stroke="rgb(var(--color-champagne))" strokeDasharray="2 2" />
        )}
        {strategyPoints.map((v, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} className="cursor-crosshair">
            <rect x={pxAt(i) - 20} y={padT} width={40} height={h - padT - padB} fill="transparent" />
            <circle cx={pxAt(i)} cy={pyAt(v)} r={activeIdx === i ? 4.2 : 2.5} fill="rgb(var(--color-emerald))" />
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
  const w = 640;
  const h = 225;
  const padL = 62;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const minP = Math.min(...prices) * 0.99;
  const maxP = Math.max(...prices) * 1.01;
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
    <div className="card-specular relative rounded-2xl border border-hairline border-line bg-surface/95 p-5 transition-all duration-200">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-type-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-semibold text-ink">
            {symbol} Institutional Spot Structure ({timeframe})
          </span>
          <span className="font-sans text-base font-semibold tabular-nums tracking-tight text-ink">
            ${activePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span
            className={`rounded-full border border-hairline px-2 py-0.5 font-mono tabular-nums ${
              positive
                ? "border-verified-border bg-verified-surface text-verified"
                : "border-denied-border bg-denied-surface text-denied"
            }`}
          >
            {positive ? "+" : ""}
            {deltaPct.toFixed(2)}%
          </span>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-[11px] text-muted tabular-nums">
          <span className="text-accent-emerald">▮ OHLC + Spot</span>
          <span className="text-accent-champagne">┈ 3-Pt SMA (${sma[idx].toLocaleString(undefined, { maximumFractionDigits: 2 })})</span>
          <span>▮ Volume</span>
        </div>
      </div>

      {hoverIdx !== null && (
        <div className="mb-3 flex flex-wrap items-center gap-4 rounded-xl border border-hairline border-accent-champagne/50 bg-raised px-3.5 py-2 font-mono text-[11px] tabular-nums">
          <span className="text-accent-champagne">Session P{hoverIdx + 1}</span>
          <span className="text-ink">Close: ${activePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          <span className="text-muted">SMA: ${sma[hoverIdx].toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          <span className={positive ? "text-accent-emerald" : "text-failed"}>
            Return: {positive ? "+" : ""}
            {deltaPct.toFixed(2)}%
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-52 w-full"
        role="img"
        aria-label={`${symbol} ${timeframe} spot price trend chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="cryptoSpotGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.28" />
            <stop offset="85%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.03" />
            <stop offset="100%" stopColor="rgb(var(--color-emerald))" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[minP, (minP + maxP) / 2, maxP].map((val, gIdx) => {
          const gy = py(val);
          return (
            <g key={gIdx}>
              <line x1={padL} y1={gy} x2={w - padR} y2={gy} stroke="rgb(var(--color-line))" strokeOpacity="0.4" strokeDasharray="3 3" />
              <text x={padL - 8} y={gy + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
                ${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(2)}
              </text>
            </g>
          );
        })}

        {volumes.map((vol, i) => {
          const barH = Math.max(5, (vol / maxVol) * 28);
          return (
            <rect
              key={`v-${i}`}
              x={px(i) - 10}
              y={h - padB - barH}
              width={20}
              height={barH}
              rx={3}
              fill="rgb(var(--color-emerald))"
              fillOpacity={idx === i ? 0.35 : 0.14}
            />
          );
        })}

        <path d={areaPath} fill="url(#cryptoSpotGlow)" />

        {/* Subtle Institutional OHLC Candlesticks */}
        {prices.map((close, i) => {
          const open = i === 0 ? close * 0.997 : prices[i - 1];
          const high = Math.max(open, close) * 1.003;
          const low = Math.min(open, close) * 0.997;
          const up = close >= open;
          const color = up ? "rgb(var(--color-emerald))" : "rgb(var(--status-failed-ink))";
          const topY = py(Math.max(open, close));
          const bodyH = Math.max(3, Math.abs(py(close) - py(open)));
          return (
            <g key={`c-${i}`} opacity={0.85}>
              <line x1={px(i)} y1={py(high)} x2={px(i)} y2={py(low)} stroke={color} strokeWidth="1.3" />
              <rect x={px(i) - 5} y={topY} width={10} height={bodyH} rx={1.5} fill={color} />
            </g>
          );
        })}

        <path d={smaPath} fill="none" stroke="rgb(var(--color-champagne))" strokeWidth="1.6" strokeDasharray="4 3" />
        <path d={pricePath} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.2" />
        {hoverIdx !== null && (
          <line x1={px(hoverIdx)} y1={padT} x2={px(hoverIdx)} y2={h - padB} stroke="rgb(var(--color-champagne))" strokeDasharray="2 2" />
        )}
        {prices.map((v, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} className="cursor-crosshair">
            <rect x={px(i) - 28} y={padT} width={56} height={h - padT - padB} fill="transparent" />
            <circle
              cx={px(i)}
              cy={py(v)}
              r={idx === i ? 4.8 : 2.5}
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
    <div className="rounded-xl border border-hairline border-line bg-raised/70 p-3 space-y-2">
      <div className="flex items-center justify-between text-type-xs">
        <span className="font-medium text-ink">VPIN Toxicity Gauge</span>
        <span className={`font-mono ${vpin >= 0.5 ? "text-failed" : "text-accent-emerald"}`}>
          {vpin.toFixed(2)} · {regime}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
        <div
          className={`h-2 rounded-full transition-all duration-300 ${vpin >= 0.5 ? "bg-failed" : "bg-accent-emerald"}`}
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
  const opPct = (operating / total) * 100;
  const resPct = (reserve / total) * 100;
  const escPct = (escrow / total) * 100;
  const c = 2 * Math.PI * 36;
  const opDash = (opPct / 100) * c;
  const resDash = (resPct / 100) * c;

  const vaults = [
    { name: "Operating Vault", amount: operating, pct: opPct, color: "bg-accent-emerald" },
    { name: "Reserve Buffer", amount: reserve, pct: resPct, color: "bg-accent-champagne" },
    { name: "Milestone Escrow", amount: escrow, pct: escPct, color: "bg-pending" },
  ];

  return (
    <div className="card-specular grid items-center gap-6 rounded-2xl border border-hairline border-line bg-surface/95 p-5 md:grid-cols-12">
      <div className="flex items-center justify-center md:col-span-4">
        <svg viewBox="0 0 100 100" className="h-32 w-32" role="img" aria-label="Segregated vault donut chart">
          <circle cx="50" cy="50" r="36" fill="none" stroke="rgb(var(--status-pending-ink))" strokeWidth="10" />
          <circle
            cx="50"
            cy="50"
            r="36"
            fill="none"
            stroke="rgb(var(--color-champagne))"
            strokeWidth="10"
            strokeDasharray={`${resDash} ${c}`}
            strokeDashoffset={-opDash}
            transform="rotate(-90 50 50)"
          />
          <circle
            cx="50"
            cy="50"
            r="36"
            fill="none"
            stroke="rgb(var(--color-emerald))"
            strokeWidth="10"
            strokeDasharray={`${opDash} ${c}`}
            transform="rotate(-90 50 50)"
          />
          <text x="50" y="47" textAnchor="middle" className="fill-muted font-sans text-[8px]">
            TOTAL
          </text>
          <text x="50" y="58" textAnchor="middle" className="fill-ink font-sans text-[11px] font-bold">
            ${total.toLocaleString()}
          </text>
        </svg>
      </div>

      <div className="space-y-3 md:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 text-type-xs">
          <span className="font-semibold text-ink">Segregated Capital Ring-Fencing</span>
          <span className="font-mono text-muted tabular-nums">100% Custody Separation</span>
        </div>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-canvas">
          {vaults.map((v) => (
            <div
              key={v.name}
              onMouseEnter={() => setSelected(v.name)}
              onMouseLeave={() => setSelected(null)}
              className={`${v.color} cursor-pointer transition-opacity hover:opacity-90`}
              style={{ width: `${Math.max(2, v.pct)}%` }}
            />
          ))}
        </div>
        <div className="grid gap-2.5 text-type-xs sm:grid-cols-3">
          {vaults.map((v) => (
            <div
              key={v.name}
              className={`rounded-xl border border-hairline p-3 tabular-nums transition ${
                selected === v.name ? "border-accent-champagne bg-raised" : "border-line bg-raised/60"
              }`}
            >
              <div className="text-muted">{v.name}</div>
              <div className="mt-1 font-sans text-sm font-semibold text-ink">
                ${v.amount.toLocaleString()}.00
              </div>
              <div className="font-mono text-[10px] text-muted">{v.pct.toFixed(1)}% Share</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DepegStressChart({ scenario }: { scenario: "depeg" | "settlement_delay" | "rpc_outage" }) {
  const curves = {
    depeg: {
      title: "Stablecoin Peg Shock & Circuit-Breaker Hold ($1.00 → $0.87 → $1.00)",
      points: [1.0, 0.99, 0.94, 0.87, 0.89, 0.96, 1.0],
    },
    settlement_delay: {
      title: "Confirmation Latency Spike & Observation Deadline (Seconds)",
      points: [30, 45, 420, 14400, 3200, 180, 35],
    },
    rpc_outage: {
      title: "Primary RPC Failure → Automatic Fallback Failover (Availability %)",
      points: [100, 0, 0, 100, 100, 100, 100],
    },
  }[scenario];

  const w = 540;
  const h = 140;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 24;
  const minV = Math.min(...curves.points);
  const maxV = Math.max(...curves.points);
  const span = Math.max(0.01, maxV - minV);
  const n = Math.max(1, curves.points.length - 1);
  const px = (i: number) => padL + (i / n) * (w - padL - padR);
  const py = (v: number) => h - padB - ((v - minV) / span) * (h - padT - padB);
  const path = curves.points.map((v, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(" ");
  const area = `${path} L${px(n).toFixed(1)},${(h - padB).toFixed(1)} L${px(0).toFixed(1)},${(h - padB).toFixed(1)} Z`;

  return (
    <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-4 space-y-2">
      <div className="text-type-xs font-semibold text-ink">{curves.title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full" role="img" aria-label={curves.title}>
        <defs>
          <linearGradient id="stressTwinGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-champagne))" stopOpacity="0.26" />
            <stop offset="100%" stopColor="rgb(var(--color-champagne))" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="rgb(var(--color-line))" />
        <path d={area} fill="url(#stressTwinGlow)" />
        <path d={path} fill="none" stroke="rgb(var(--color-champagne))" strokeWidth="2.4" />
        {curves.points.map((v, i) => (
          <g key={i}>
            <circle cx={px(i)} cy={py(v)} r="3.2" fill="rgb(var(--color-emerald))" />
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
        strokeWidth="1.8"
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
    <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-5 space-y-3">
      <div className="flex items-center justify-between text-type-xs">
        <span className="font-semibold text-ink">Order Flow Imbalance (OFI)</span>
        <span className="font-mono text-accent-champagne">VPIN: {vpin.toFixed(2)}</span>
      </div>
      <div className="space-y-2">
        {ofiValues.map((val, idx) => {
          const pct = Math.min(100, Math.round((Math.abs(val) / maxAbs) * 100));
          const pos = val >= 0;
          return (
            <div key={idx} className="flex items-center gap-2 font-mono text-type-xs tabular-nums">
              <span className="w-8 text-muted">T{idx + 1}</span>
              <div className="h-2.5 flex-1 rounded-full bg-canvas">
                <div className={`h-2.5 rounded-full ${pos ? "bg-accent-emerald" : "bg-failed"}`} style={{ width: `${pct}%` }} />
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
    <div className="card-specular rounded-2xl border border-hairline border-line bg-surface/95 p-4">
      <div className="mb-2 text-type-xs font-semibold text-ink">Process Dependency &amp; SPOF Map</div>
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
                rx={10}
                fill="rgb(var(--color-raised))"
                stroke={stroke}
                strokeWidth="1.6"
              />
              <text x={node.x + 36} y={41} textAnchor="middle" fill="rgb(var(--color-ink))" fontSize="11" fontFamily="sans-serif" fontWeight="600">
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
