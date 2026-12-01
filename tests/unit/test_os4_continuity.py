import json
from pathlib import Path
from unittest import TestCase

from backend.app.business_os.continuity.analyzer import Graph, analyze

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures/business_os/os4_os5_os6_scenarios.json"


class ContinuityTests(TestCase):
    def test_authorization_absence_and_safe_offline_projection(self) -> None:
        raw = json.loads(FIXTURE.read_text(encoding="utf-8"))["os4_continuity_twin"]
        graph = Graph.model_validate({
            "process_id": raw["process_id"], "nodes": raw["nodes"],
            "edges": [{"from_node": e["from"], "to_node": e["to"]} for e in raw["edges"]],
        })
        pack = analyze(
            graph, allowed_process_ids=frozenset({"RESTORATION_DISPATCH"}),
            allowed_node_ids=frozenset({"intake", "authorize", "dispatch", "verify"}),
            allowed_runbooks=frozenset({"RB-TEST-01", "RB-TEST-02", "RB-TEST-03", "RB-TEST-04"}),
            allowed_roles=frozenset({"intake_coordinator", "intake_backup", "operations_approver",
                                     "dispatcher", "dispatch_backup", "quality_reviewer", "quality_backup"}),
        )
        self.assertEqual(len(pack.single_points_of_failure), 1)
        failure = pack.model_dump(mode="json")["single_points_of_failure"][0]
        self.assertEqual(failure["node_id"], "authorize")
        self.assertEqual(failure["blocked_nodes"], ["authorize", "dispatch", "verify"])
        self.assertIn("intake_backup", failure["suggested_backup_roles"])
        self.assertEqual(set(pack.model_dump()["graph"]["nodes"][0]),
                         {"id", "owner_role", "backup_owner_roles", "runbook_ref"})
