"use client";

import { useState } from "react";
import { buildMockWarRoomTurns, IS_DEMO_STATIC } from "../demo/mockApi";
import { API_BASE } from "../lib/api";
import { ArrowRightIcon, SparklesIcon } from "./Icons";

interface WarRoomTurn {
  role: string;
  content: string;
}

interface Props {
  title: string;
  subtitle: string;
  endpointPath: string;
  quickPrompts: string[];
  token: string | null;
  onStart?: () => void;
  actionButtonLabel?: string;
  onStageAction?: (synthesisText: string) => void;
}

const ROLE_META: Record<string, { title: string; code: string; badge: string }> = {
  bull_analyst: {
    title: "Bull Strategist",
    code: "BS",
    badge: "border-verified-border bg-verified-surface text-verified",
  },
  bear_analyst: {
    title: "Macro Risk Bear",
    code: "MB",
    badge: "border-denied-border bg-denied-surface text-denied",
  },
  risk_officer: {
    title: "Quantitative Risk Officer",
    code: "QR",
    badge: "border-pending-border bg-pending-surface text-pending",
  },
  synthesis_chair: {
    title: "Executive Synthesis Chair",
    code: "EC",
    badge: "border-accent-champagne bg-raised text-accent-champagne",
  },
  ops_diagnostician: {
    title: "Operations Diagnostician",
    code: "OD",
    badge: "border-pending-border bg-pending-surface text-pending",
  },
  financial_controller: {
    title: "Financial Controller",
    code: "FC",
    badge: "border-verified-border bg-verified-surface text-verified",
  },
  governance_auditor: {
    title: "Governance Auditor",
    code: "GA",
    badge: "border-denied-border bg-denied-surface text-denied",
  },
  chief_of_staff: {
    title: "Executive Chief of Staff",
    code: "CS",
    badge: "border-accent-champagne bg-raised text-accent-champagne",
  },
};

export function AiWarRoom({
  title,
  subtitle,
  endpointPath,
  quickPrompts,
  token,
  onStart,
  actionButtonLabel,
  onStageAction,
}: Props) {
  const [question, setQuestion] = useState(quickPrompts[0] ?? "");
  const [turns, setTurns] = useState<WarRoomTurn[]>([]);
  const [streaming, setStreaming] = useState(false);

  async function runStream(promptText?: string) {
    const q = (promptText ?? question).trim();
    if (promptText) setQuestion(promptText);
    onStart?.();
    setTurns([]);
    setStreaming(true);

    if (IS_DEMO_STATIC) {
      const mockTurns = buildMockWarRoomTurns(endpointPath, q);
      for (const t of mockTurns) {
        await new Promise((r) => setTimeout(r, 220));
        setTurns((prev) => [...prev, t]);
      }
      setStreaming(false);
      return;
    }

    const sep = endpointPath.includes("?") ? "&" : "?";
    const url = `${API_BASE}${endpointPath}${sep}question=${encodeURIComponent(q)}`;

    try {
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });

      if (!res.body) {
        const text = await res.text();
        const parsed = text
          .split("\n")
          .filter((l) => l.startsWith("data: "))
          .map((l) => JSON.parse(l.slice(6)) as WarRoomTurn);
        setTurns(parsed);
        setStreaming(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const ev of events) {
          const line = ev.split("\n").find((l) => l.startsWith("data: "));
          if (line) {
            const turn = JSON.parse(line.slice(6)) as WarRoomTurn;
            setTurns((prev) => [...prev, turn]);
          }
        }
      }
    } finally {
      setStreaming(false);
    }
  }

  const finalTurn = turns.length === 4 ? turns[3] : null;

  return (
    <div className="card-specular rounded-2xl border border-hairline border-line bg-raised p-5 space-y-4 transition-all duration-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-hairline border-accent-champagne/40 bg-surface text-accent-champagne">
            <SparklesIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-semibold text-ink">{title}</h2>
            <p className="text-type-xs text-muted">{subtitle}</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-mono text-type-xs ${
            streaming
              ? "border-accent-champagne bg-surface text-accent-champagne"
              : "border-line bg-surface text-muted"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${streaming ? "animate-pulse bg-accent-champagne" : "bg-accent-emerald"}`} />
          {streaming ? "Live Specialist Debate" : "4 Specialists Ready"}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {quickPrompts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => runStream(p)}
            className="rounded-full border border-hairline border-line bg-surface px-3 py-1 text-type-xs text-muted transition hover:border-accent-champagne hover:text-ink"
          >
            {p}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runStream();
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask the 4-specialist council..."
          aria-label="Ask AI War Room"
          className="min-w-0 flex-1 rounded-full border border-hairline border-control bg-surface px-4 py-2 text-type-xs text-ink"
        />
        <button
          type="submit"
          disabled={streaming}
          className="inline-flex items-center gap-1.5 rounded-full bg-accent-emerald px-4 py-2 text-type-xs font-semibold text-canvas shadow transition hover:opacity-90 disabled:opacity-50"
        >
          {streaming ? "Deliberating..." : "Convene Council"}
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </button>
      </form>

      {turns.length > 0 && (
        <ul className="space-y-2.5 border-t border-hairline border-line pt-3 text-type-xs">
          {turns.map((turn, idx) => {
            const meta = ROLE_META[turn.role] ?? {
              title: turn.role,
              code: "AI",
              badge: "border-line bg-raised text-ink",
            };
            return (
              <li key={idx} className="rounded-xl border border-hairline border-line bg-surface p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-hairline font-mono text-[10px] font-bold ${meta.badge}`}>
                      {meta.code}
                    </span>
                    <span className="font-semibold text-ink">{meta.title}</span>
                  </div>
                  <span className="font-mono text-[11px] text-muted">Stage {idx + 1}/4</span>
                </div>
                <p className="leading-relaxed text-muted">{turn.content}</p>
              </li>
            );
          })}
        </ul>
      )}

      {finalTurn && actionButtonLabel && onStageAction && !streaming && (
        <div className="flex items-center justify-end border-t border-hairline border-line pt-3">
          <button
            type="button"
            onClick={() => onStageAction(finalTurn.content)}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline border-accent-champagne bg-surface px-4 py-2 text-type-xs font-semibold text-accent-champagne transition hover:bg-canvas"
          >
            {actionButtonLabel}
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
