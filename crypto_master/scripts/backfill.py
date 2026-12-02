import argparse
import asyncio

from backend.app.ingestion import coinbase_once

if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Read-only Coinbase historical backfill, rate-limited in 300-minute windows"
    )
    parser.add_argument("--days", type=int, default=7)
    args = parser.parse_args()
    if not 1 <= args.days <= 3650:
        raise SystemExit("Choose 1-3650 days; validate provider coverage and licensing first")
    print("Bars processed:", asyncio.run(coinbase_once(args.days * 1440)))
