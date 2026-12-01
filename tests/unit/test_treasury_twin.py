import csv
import json
from decimal import Decimal
from pathlib import Path
from time import perf_counter_ns
from unittest import TestCase

from backend.app.treasury.twin.engine import Asset, evaluate

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures/treasury"


class TreasuryTwinTests(TestCase):
    def test_full_batch_and_all_scenario_expectations(self) -> None:
        with (FIXTURES / "obligations_1000.csv").open(encoding="utf-8", newline="") as source:
            obligations = list(csv.DictReader(source))
        fixture = json.loads((FIXTURES / "scenarios.json").read_text(encoding="utf-8"))
        self.assertEqual(len(obligations), 1000)
        self.assertEqual({item["id"] for item in fixture["scenarios"]}, {"depeg", "settlement_delay", "rpc_outage"})
        liability = sum((Decimal(row["amount_usdc"]) for row in obligations), Decimal("0.000000"))
        self.assertEqual(liability, Decimal("650643.518500"))
        asset = Asset.model_validate(fixture["asset"])
        started = perf_counter_ns()
        for scenario in fixture["scenarios"]:
            with self.subTest(scenario=scenario["id"]):
                result = evaluate(obligations, asset=asset, scenario_id=scenario["id"],
                                  parameters=scenario["parameters"])
                self.assertEqual(result.total_obligations, 1000)
                self.assertEqual(result.total_liability, liability)
                self.assertEqual(result.total_liability.as_tuple().exponent, -6)
                self.assertEqual(result.metrics, scenario["expected"])
        self.assertLess(perf_counter_ns() - started, 2_000_000_000)
