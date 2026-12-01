"use client";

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
  const w = 440;
  const h = 150;
  const pad = 20;
  const all = [...strategyPoints, ...benchmarkPoints];
  const minV = Math.min(...all, 0.98);
  const maxV = Math.max(...all, 1.02);
  const span = Math.max(0.001, maxV - minV);
  const n = Math.max(1, strategyPoints.length - 1);

  const toPath = (pts: number[]) =>
    pts
      .map((v, i) => {
        const px = pad + (i / n) * (w - pad * 2);
        const py = h - pad - ((v - minV) / span) * (h - pad * 2);
        return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div className="rounded border border-hairline border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between text-type-xs">
        <span className="font-medium text-ink">Net Equity Curve vs. Spot Benchmark</span>
        <div className="flex gap-3 font-mono">
          <span className="text-accent-emerald">─ Strategy (Net)</span>
          <span className="text-muted">─ BTC/ETH Hold</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full" role="img" aria-label="Crypto strategy equity curve">
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="rgb(var(--color-line))" strokeWidth="1" />
        <path d={toPath(benchmarkPoints)} fill="none" stroke="rgb(var(--color-muted))" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d={toPath(strategyPoints)} fill="none" stroke="rgb(var(--color-emerald))" strokeWidth="2.2" />
      </svg>
    </div>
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
