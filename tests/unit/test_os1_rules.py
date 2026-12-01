import csv
from datetime import datetime
from pathlib import Path
from unittest import TestCase

from backend.app.business_os.immune.rules import evaluate

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures/business_os/os1_property_services.csv"


class RuleTests(TestCase):
    def test_fixture(self) -> None:
        with FIXTURE.open(encoding="utf-8", newline="") as source:
            rows = list(csv.DictReader(source))
        expected = {row["record_id"]: (row.pop("expected_rule"), row.pop("expected_outcome")) for row in rows}
        clocks = {datetime.fromisoformat(row.pop("as_of")) for row in rows}
        self.assertEqual(len(clocks), 1)
        result = evaluate(rows, as_of=clocks.pop())
        self.assertEqual(sum(f.outcome == "alert" for f in result.issues), 4)
        self.assertEqual(sum(f.outcome == "suppressed" for f in result.issues), 1)
        self.assertEqual(len(result.source_health), 1)
        self.assertEqual({f.record_id: (f.rule, f.outcome) for f in (*result.issues, *result.source_health)}, expected)
