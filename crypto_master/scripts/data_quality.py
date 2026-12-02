import asyncio
import json
from datetime import timedelta

from backend.app.db import rows, transaction


async def main() -> None:
    report = {}
    async with transaction() as db:
        for symbol in ("BTC/USD", "ETH/USD"):
            data = await rows(
                db,
                "SELECT ts_utc,available_at,open,high,low,close,volume FROM market_candles WHERE symbol=:s ORDER BY ts_utc",
                {"s": symbol},
            )
            missing = []
            for a, b in zip(data, data[1:], strict=False):
                if b["ts_utc"] - a["ts_utc"] > timedelta(minutes=1):
                    missing.append(
                        {"after": a["ts_utc"].isoformat(), "before": b["ts_utc"].isoformat()}
                    )
            report[symbol] = {
                "rows": len(data),
                "gaps": missing,
                "coverage_start": str(data[0]["ts_utc"]) if data else None,
                "coverage_end": str(data[-1]["ts_utc"]) if data else None,
                "availability_note": "Historical backfill availability is ingestion time, not reconstructed original publication time.",
            }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
