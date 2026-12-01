import json
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from unittest import TestCase

from quant.microstructure import (
    Quote, Trade, congressional_disclosures_as_of, quote_ofi,
    sec_filings_as_of, volume_bucket_vpin,
)

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures/market/m01_m04_seed.json"


class MicrostructureTests(TestCase):
    def setUp(self) -> None:
        self.seed = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_ofi_and_vpin(self) -> None:
        for symbol, ofi, vpin in (
            ("BTC-USD", ["0.30", "0.90"], "0.25"),
            ("ETH-USD", ["-2.00", "-7.00"], "0.50"),
        ):
            with self.subTest(symbol=symbol):
                quotes = [Quote.model_validate_json(json.dumps(dict(zip(self.seed["quote_columns"], row, strict=True))))
                          for row in self.seed["quotes"] if row[1] == symbol]
                trades = [Trade.model_validate_json(json.dumps(dict(zip(self.seed["trade_columns"], row, strict=True))))
                          for row in self.seed["trades"] if row[1] == symbol]
                expected = self.seed["microstructure_expected"][symbol]
                self.assertEqual([format(value, ".2f") for value in quote_ofi(quotes)], ofi)
                metric = volume_bucket_vpin(trades, bucket_size=Decimal(expected["vpin_bucket_size_base"]),
                                            window=expected["vpin_window_buckets"])
                self.assertIsNotNone(metric)
                self.assertEqual(format(metric, ".2f"), vpin)

    def test_point_in_time_cases(self) -> None:
        for records, cases, visible in (
            ("sec_filings", "sec_point_in_time_cases", sec_filings_as_of),
            ("congressional_disclosures", "congressional_point_in_time_cases", congressional_disclosures_as_of),
        ):
            for case in self.seed[cases]:
                with self.subTest(source=records, cutoff=case["as_of"]):
                    actual = visible(self.seed[records], datetime.fromisoformat(case["as_of"]))
                    self.assertEqual([item["id"] for item in actual], case["expected_ids"])
