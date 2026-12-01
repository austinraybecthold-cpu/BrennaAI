"use client";

import { useState } from "react";

export function BrennaLogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="rgb(var(--color-raised))" stroke="rgb(var(--color-emerald))" strokeOpacity="0.55" strokeWidth="1.4" />
      <path d="M16 6.5L24.5 11.4V20.6L16 25.5L7.5 20.6V11.4L16 6.5Z" stroke="rgb(var(--color-champagne))" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M11.5 16L14.7 19.2L20.8 13" stroke="rgb(var(--color-emerald))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CryptoTokenIcon({ symbol, className = "h-6 w-6" }: { symbol: string; className?: string }) {
  const base = symbol.split("-")[0];
  if (base === "BTC") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="rgb(var(--color-champagne) / 0.16)" stroke="rgb(var(--color-champagne))" strokeWidth="1.4" />
        <path d="M9.5 7.5H13.2C14.5 7.5 15.3 8.2 15.3 9.3C15.3 10.1 14.8 10.7 14 10.9C15.1 11.1 15.8 11.9 15.8 13C15.8 14.4 14.7 15.2 13.1 15.2H9.5V7.5ZM10.8 6V7.5M13.2 6V7.5M10.8 15.2V16.8M13.2 15.2V16.8M9.5 11.2H13.5" stroke="rgb(var(--color-champagne))" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (base === "ETH") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="rgb(var(--status-pending-ink) / 0.14)" stroke="rgb(var(--status-pending-ink))" strokeWidth="1.4" />
        <path d="M12 5.5L16.5 12.2L12 14.8L7.5 12.2L12 5.5Z" stroke="rgb(var(--status-pending-ink))" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M7.5 13.8L12 18.5L16.5 13.8L12 16.2L7.5 13.8Z" stroke="rgb(var(--status-pending-ink))" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    );
  }
  if (base === "SOL") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="rgb(var(--color-emerald) / 0.15)" stroke="rgb(var(--color-emerald))" strokeWidth="1.4" />
        <path d="M8 8.5H15.2L16.5 7.2H9.3L8 8.5ZM7.5 12H15.2L16.5 10.7H8.8L7.5 12ZM8 15.5H15.2L16.5 14.2H9.3L8 15.5Z" stroke="rgb(var(--color-emerald))" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    );
  }
  if (base === "AVAX") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="rgb(var(--status-denied-ink) / 0.15)" stroke="rgb(var(--status-denied-ink))" strokeWidth="1.4" />
        <path d="M12 6.8L17 15.8H14L12 12.1L10 15.8H7L12 6.8Z" stroke="rgb(var(--status-denied-ink))" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    );
  }
  if (base === "LINK") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="rgb(var(--status-pending-ink) / 0.15)" stroke="rgb(var(--status-pending-ink))" strokeWidth="1.4" />
        <path d="M12 6.8L16.5 9.4V14.6L12 17.2L7.5 14.6V9.4L12 6.8Z" stroke="rgb(var(--status-pending-ink))" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="rgb(var(--color-emerald) / 0.12)" stroke="rgb(var(--color-emerald))" strokeWidth="1.4" />
      <path d="M12 6.8C14.5 9.6 15.8 11.4 15.8 13.4C15.8 15.5 14.1 17.2 12 17.2C9.9 17.2 8.2 15.5 8.2 13.4C8.2 11.4 9.5 9.6 12 6.8Z" stroke="rgb(var(--color-emerald))" strokeWidth="1.4" />
    </svg>
  );
}

export function ShieldCheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M10 2.5L16.2 5V9.8C16.2 13.6 13.6 16.6 10 17.7C6.4 16.6 3.8 13.6 3.8 9.8V5L10 2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7.3 10.1L9.2 12L13 8.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function VaultIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="14" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12.6 10H14.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ChartCandleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M6 3.5V16.5M14 3.5V16.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="4.3" y="6.5" width="3.4" height="6" rx="1" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="12.3" y="8" width="3.4" height="5.5" rx="1" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function LayersIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M10 3.2L17 7L10 10.8L3 7L10 3.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M3 10.5L10 14.2L17 10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 13.8L10 17.5L17 13.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SparklesIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M10 2.8L11.6 7.4L16.2 9L11.6 10.6L10 15.2L8.4 10.6L3.8 9L8.4 7.4L10 2.8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M15.5 13.5L16.2 15.3L18 16L16.2 16.7L15.5 18.5L14.8 16.7L13 16L14.8 15.3L15.5 13.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function SearchIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M13.2 13.2L17 17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ArrowRightIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M4 10H16M11.5 5.5L16 10L11.5 14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowLeftIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M16 10H4M8.5 5.5L4 10L8.5 14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlayIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M6.5 4.8L15.5 10L6.5 15.2V4.8Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function SunIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 2.5V4.3M10 15.7V17.5M2.5 10H4.3M15.7 10H17.5M4.7 4.7L6 6M14 14L15.3 15.3M15.3 4.7L14 6M6 14L4.7 15.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function MoonIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M15.5 11.8C14.4 12.4 13.1 12.7 11.8 12.5C8.8 12.1 6.7 9.4 7.1 6.4C7.3 5.2 7.8 4.2 8.6 3.4C5.5 4 3.3 6.9 3.7 10.3C4.2 13.9 7.5 16.5 11.1 16C13.2 15.7 14.9 14.1 15.5 11.8Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckCircleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6.8 10.2L8.9 12.3L13.3 7.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      className={`inline-flex items-center gap-1 rounded-full border border-hairline px-2.5 py-0.5 font-mono text-[11px] transition ${
        copied
          ? "border-verified-border bg-verified-surface text-verified"
          : "border-line bg-surface text-muted hover:border-control hover:text-ink"
      }`}
    >
      {copied ? "Copied" : label}
    </button>
  );
}
