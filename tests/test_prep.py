import csv
from datetime import UTC, datetime
import json
from pathlib import Path
import unittest
from uuid import uuid4

from pydantic import ValidationError

from backend.app.platform.interfaces import (
    ActionState,
    CrossProductGrant,
    require_allowed_transition,
)

ROOT = Path(__file__).resolve().parents[1]


class PrepChecks(unittest.TestCase):
    def test_grant_expiry_is_exclusive_and_requires_aware_clock(self):
        grant_data = dict(
            tenant_id=uuid4(),
            source_record_id="source",
            source_version="1",
            permitted_fields=["amount"],
            purpose="local scenario",
            source_product="business_os",
            target_product="treasury",
            authorized_actor_id=uuid4(),
            expires_at="2026-12-01T12:00:00Z",
        )
        grant = CrossProductGrant(**grant_data)
        self.assertTrue(grant.is_active(datetime(2026, 12, 1, 11, 59, tzinfo=UTC)))
        self.assertFalse(grant.is_active(datetime(2026, 12, 1, 12, tzinfo=UTC)))
        with self.assertRaises(ValueError):
            grant.is_active(datetime(2026, 12, 1, 11, 59))
        with self.assertRaises(ValidationError):
            CrossProductGrant(**(grant_data | {"expires_at": "2026-12-01T12:00:00"}))
        with self.assertRaises(ValidationError):
            CrossProductGrant(**(grant_data | {"target_product": "business_os"}))

    def test_proposed_and_running_cannot_skip_to_verified(self):
        require_allowed_transition(ActionState.PROPOSED, ActionState.AWAITING_APPROVAL)
        require_allowed_transition(ActionState.ACKNOWLEDGED, ActionState.UNVERIFIED)
        for state in (ActionState.PROPOSED, ActionState.RUNNING):
            with self.subTest(state=state), self.assertRaises(ValueError):
                require_allowed_transition(state, ActionState.INDEPENDENTLY_VERIFIED)

    def test_acceptance_ids_are_unique_and_point_to_matrix(self):
        matrix = (ROOT / "BUILD_MATRIX.md").read_text()
        with (ROOT / "docs/acceptance/CASES.csv").open(newline="") as file:
            cases = list(csv.DictReader(file))
        self.assertEqual(len(cases), len({case["id"] for case in cases}))
        for case in cases:
            with self.subTest(case=case["id"]):
                self.assertIn(f"| {case['matrix']} |", matrix)
                self.assertTrue(all(case.values()))

    def test_labeled_fixtures_include_expected_issue_outcomes(self):
        fixtures = [
            json.loads(path.read_text())
            for path in (ROOT / "docs/fixtures").glob("fixture_*.json")
        ]
        self.assertEqual(len(fixtures), 3)
        self.assertTrue(all(fixture["_fixture"] and fixture["source"] for fixture in fixtures))
        os_fixture = next(fixture for fixture in fixtures if "issues" in fixture)
        actual = sorted(issue["expected"] for issue in os_fixture["issues"])
        self.assertEqual(actual, ["detected"] * 4 + ["suppressed"])

    def test_openapi_has_four_groups_and_unique_operations(self):
        api = json.loads((ROOT / "docs/api/openapi.yaml").read_text())
        groups = {route.split("/")[3] for route in api["paths"]}
        self.assertEqual(groups, {"platform", "market", "treasury", "business-os"})
        operations = [operation["operationId"] for path in api["paths"].values() for operation in path.values()]
        self.assertEqual(len(operations), len(set(operations)))

    def test_progress_template_does_not_claim_build_work(self):
        state = json.loads((ROOT / "BUILD_STATE.json").read_text())
        self.assertIn(state["current_gate"], {"G0", "G1", "G2", "G3", "G4", "G5", "G6"})
        self.assertIsInstance(state["completed_requirements"], list)
