"""Public read-only market backfill & dataset QA hasher (Coinbase Spot candles + gap detection + SHA-256 manifest)."""
from __future__ import annotations

import argparse
from datetime import UTC, datetime, timedelta
import hashlib
import json
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

from quant.engine.contracts import Candle, D
from quant.engine.research import gaps


def fetch_coinbase_candles(product: str = "BTC-USD", granularity: int = 3600, limit: int = 48) -> tuple[list[Candle], str]:
    """Fetch public hourly OHLCV candles from Coinbase Exchange or generate labeled deterministic archive."""
    pair = "ETH/USD" if product.upper().startswith("ETH") else "BTC/USD"
    url = f"https://api.exchange.coinbase.com/products/{product}/candles?granularity={granularity}"
    try:
        req = Request(url, headers={"Accept": "application/json", "User-Agent": "BrennaAI-Backfill/0.1"})
        with urlopen(req, timeout=4.0) as resp:  # noqa: S310
            raw = json.loads(resp.read().decode("utf-8"))
        rows = sorted(raw[:limit], key=lambda r: int(r[0]))
        candles = [
            Candle(
                symbol=pair,
                ts=datetime.fromtimestamp(int(r[0]), tz=UTC),
                available_at=datetime.fromtimestamp(int(r[0]) + granularity, tz=UTC),
                low=D(str(r[1])),
                high=D(str(r[2])),
                open=D(str(r[3])),
                close=D(str(r[4])),
                volume=D(str(r[5])),
            )
            for r in rows
        ]
        if len(candles) >= 25:
            return candles, "live_coinbase_public_rest"
    except Exception:
        pass

    # Deterministic offline fallback clearly labeled as synthetic archive
    base_ts = datetime(2026, 11, 29, 0, 0, tzinfo=UTC)
    base_px = D("3380") if pair == "ETH/USD" else D("92800")
    step_px = D("4.5") if pair == "ETH/USD" else D("78.0")
    fallback: list[Candle] = []
    for i in range(limit):
        ts = base_ts + timedelta(seconds=i * granularity)
        drift = step_px * D(i) - (step_px * D(3) if i % 7 == 0 else D(0))
        op = base_px + drift
        cl = op + (step_px if i % 3 != 0 else -step_px / D(2))
        hi = max(op, cl) + step_px / D(2)
        lo = min(op, cl) - step_px / D(2)
        fallback.append(
            Candle(
                symbol=pair,
                ts=ts,
                available_at=ts + timedelta(seconds=granularity),
                open=op,
                high=hi,
                low=lo,
                close=cl,
                volume=D(str(42 + (i % 19) * 3)),
            )
        )
    return fallback, "deterministic_offline_archive"


def build_dataset_manifest(symbol: str = "BTC-USD", output_dir: Path | None = None) -> dict[str, Any]:
    candles, provenance = fetch_coinbase_candles(symbol, granularity=3600, limit=48)
    detected_gaps = gaps(candles, timedelta(hours=1))
    serialized = [c.model_dump(mode="json") for c in candles]
    canonical_bytes = json.dumps(serialized, sort_keys=True, separators=(",", ":")).encode("utf-8")
    dataset_sha256 = hashlib.sha256(canonical_bytes).hexdigest()

    manifest = {
        "symbol": symbol,
        "provenance": provenance,
        "bar_interval_seconds": 3600,
        "bar_count": len(candles),
        "first_bar_ts": candles[0].ts.isoformat(),
        "last_bar_ts": candles[-1].ts.isoformat(),
        "missing_gap_windows": [[a.isoformat(), b.isoformat()] for a, b in detected_gaps],
        "dataset_sha256": dataset_sha256,
        "notice": "OHLCV candle snapshot; not historical L2 order-book depth.",
    }
    if output_dir is not None:
        output_dir.mkdir(parents=True, exist_ok=True)
        (output_dir / f"backfill_{symbol.lower().replace('-', '_')}.json").write_text(
            json.dumps({"manifest": manifest, "candles": serialized}, indent=2),
            encoding="utf-8",
        )
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("data/backfill_snapshots"))
    args = parser.parse_args()
    summaries = [build_dataset_manifest(sym, args.out) for sym in ("BTC-USD", "ETH-USD")]
    print(json.dumps(summaries, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
