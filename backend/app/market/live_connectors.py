"""Read-only public exchange feed connectors (Coinbase Spot, Polymarket Gamma, Deribit Options) with honest offline fallback."""
from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
import json
from typing import Any
from urllib.request import Request, urlopen

from quant.engine.contracts import Book, D
from quant.engine.microstructure import skew_25d


def _http_json(url: str, timeout: float = 3.5) -> Any:
    req = Request(url, headers={"Accept": "application/json", "User-Agent": "BrennaAI-Research/0.1"})
    with urlopen(req, timeout=timeout) as resp:  # noqa: S310 - fixed first-party HTTPS endpoints only
        return json.loads(resp.read().decode("utf-8"))


def probe_public_feeds(symbol: str = "BTC-USD", *, allow_network: bool = True) -> dict[str, Any]:
    """Attempt live read-only public schema probe; fall back deterministically if network is sandboxed."""
    is_eth = symbol.upper().startswith("ETH")
    cb_product = "ETH-USD" if is_eth else "BTC-USD"
    deribit_ccy = "ETH" if is_eth else "BTC"
    pair = "ETH/USD" if is_eth else "BTC/USD"
    now = datetime.now(UTC)

    results: dict[str, Any] = {
        "symbol": symbol,
        "probed_at": now.isoformat(),
        "connectors": {},
    }

    # 1. Coinbase Exchange Public L2 Book
    try:
        if not allow_network:
            raise OSError("Network disabled by caller")
        raw_cb = _http_json(f"https://api.exchange.coinbase.com/products/{cb_product}/book?level=1")
        bid_px, bid_sz, _ = raw_cb["bids"][0]
        ask_px, ask_sz, _ = raw_cb["asks"][0]
        book = Book.model_validate(
            dict(symbol=pair, ts=now, bid=str(bid_px), ask=str(ask_px), bid_size=str(bid_sz), ask_size=str(ask_sz))
        )
        mid = (book.bid + book.ask) / D(2)
        spread_bps = ((book.ask - book.bid) / mid * D(10000)).quantize(Decimal("0.01"))
        results["connectors"]["coinbase"] = {
            "mode": "live_public_api",
            "bid": str(book.bid),
            "ask": str(book.ask),
            "spread_bps": str(spread_bps),
            "sequence": raw_cb.get("sequence"),
        }
    except Exception as exc:
        fb_bid = "3484.50" if is_eth else "96418.00"
        fb_ask = "3485.90" if is_eth else "96423.00"
        results["connectors"]["coinbase"] = {
            "mode": "deterministic_fixture_fallback",
            "reason": type(exc).__name__,
            "bid": fb_bid,
            "ask": fb_ask,
            "spread_bps": "4.02" if is_eth else "0.52",
            "sequence": None,
        }

    # 2. Polymarket Gamma Active Markets
    try:
        if not allow_network:
            raise OSError("Network disabled by caller")
        raw_pm = _http_json("https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=3")
        sample_titles = [str(m.get("question", ""))[:72] for m in (raw_pm or [])[:2] if isinstance(m, dict)]
        results["connectors"]["polymarket"] = {
            "mode": "live_public_api",
            "markets_sampled": len(raw_pm) if isinstance(raw_pm, list) else 0,
            "sample_questions": sample_titles,
        }
    except Exception as exc:
        results["connectors"]["polymarket"] = {
            "mode": "deterministic_fixture_fallback",
            "reason": type(exc).__name__,
            "markets_sampled": 3,
            "sample_questions": ["Fed rate decision macro window (fixture)", "Spot ETF custody flow milestone (fixture)"],
        }

    # 3. Deribit Public Option Book Summaries
    try:
        if not allow_network:
            raise OSError("Network disabled by caller")
        raw_db = _http_json(
            f"https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency={deribit_ccy}&kind=option"
        )
        rows = raw_db.get("result", []) if isinstance(raw_db, dict) else []
        results["connectors"]["deribit"] = {
            "mode": "live_public_api",
            "active_option_contracts": len(rows),
            "skew_25d_demo_iv_pts": str(
                skew_25d([(D("0.20"), D("53"), "C"), (D("0.30"), D("57"), "C"), (D("-0.20"), D("51"), "P"), (D("-0.30"), D("55"), "P")])
            ),
        }
    except Exception as exc:
        results["connectors"]["deribit"] = {
            "mode": "deterministic_fixture_fallback",
            "reason": type(exc).__name__,
            "active_option_contracts": 412 if not is_eth else 328,
            "skew_25d_demo_iv_pts": "-2.6" if is_eth else "2.9",
        }

    any_live = any(v.get("mode") == "live_public_api" for v in results["connectors"].values())
    results["overall_mode"] = "live_public_api" if any_live else "deterministic_fixture_fallback"
    return results
