"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BrennaLogoMark } from "../../components/Icons";
import { Research33Lab } from "../../components/Research33Lab";
import { apiFetch } from "../../lib/api";

export default function Research33Page() {
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ token: string }>("/api/v1/platform/demo/bootstrap", { method: "POST" }).then((res) => {
      if (res.ok && res.data?.token) setToken(res.data.token);
    });
  }, []);

  return (
    <div className="bg-grid-architectural min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-hairline border-line bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-full border border-hairline border-line bg-raised px-3 py-1 text-type-xs font-medium text-muted hover:text-ink"
            >
              ← Unified Cockpit
            </Link>
            <BrennaLogoMark className="h-6 w-6" />
            <span className="font-mono text-type-xs font-bold tracking-[0.18em] text-ink">
              BRENNAAI / AUDITABLE RESEARCH 33
            </span>
          </div>
          <span className="font-mono text-[11px] text-verified">BTC/USD · ETH/USD Non-Custodial Research</span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Research33Lab token={token} />
      </main>
    </div>
  );
}
