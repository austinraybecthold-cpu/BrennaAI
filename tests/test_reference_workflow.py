from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from reference_workflow.workflow import Conflict, Denied, Workflow


class ReferenceWorkflowChecks(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.state = Path(folder) / "state.db"
        self.source = Path(folder) / "source.db"
        self.workflow = Workflow(self.state, self.source)
        for tenant in ("prairie", "neighbor"):
            self.workflow.seed(tenant, "overdue")
        self.action = self.workflow.propose("prairie", "fixture-operator", "overdue", "key")

    def receipt(self):
        return self.workflow.receipt("prairie", "fixture-operator", self.action)

    def approve(self):
        self.workflow.approve("prairie", "fixture-approver", self.action, self.receipt()["digest"])

    def test_approval_acknowledgment_and_readback_are_distinct(self):
        with self.assertRaises(Conflict):
            self.workflow.execute_fixture("prairie", self.action)
        self.approve()
        self.workflow.execute_fixture("prairie", self.action)
        self.assertEqual(self.receipt()["state"], "acknowledged")
        self.assertEqual(self.workflow.verify("prairie", self.action), "independently_verified")
        self.assertTrue(self.receipt()["evidence"]["action_matches"])

    def test_foreign_tenant_and_wrong_actor_are_denied(self):
        with self.assertRaises(Denied):
            self.workflow.receipt("neighbor", "fixture-operator", self.action)
        with self.assertRaises(Denied):
            self.workflow.approve("prairie", "fixture-operator", self.action, self.receipt()["digest"])
        self.assertEqual(self.receipt()["state"], "awaiting_approval")

    def test_duplicate_requests_reuse_id_and_changed_payload_conflicts(self):
        self.assertEqual(self.action, self.workflow.propose("prairie", "fixture-operator", "overdue", "key"))
        with self.assertRaises(Conflict):
            self.workflow.propose("prairie", "fixture-operator", "another-issue", "key")

    def test_unavailable_readback_leaves_unverified_state(self):
        self.approve()
        self.workflow.execute_fixture("prairie", self.action)
        self.assertEqual(self.workflow.verify("prairie", self.action, readback_available=False), "unverified")
        self.assertIsNone(self.receipt()["evidence"]["observed_status"])
        self.assertEqual(self.workflow.verify("prairie", self.action), "independently_verified")

    def test_interruption_after_effect_resumes_without_applying_again(self):
        self.approve()
        with self.assertRaisesRegex(RuntimeError, "Simulated worker interruption"):
            self.workflow.execute_fixture("prairie", self.action, interrupt_after_write=True)
        self.assertEqual(self.receipt()["state"], "queued")
        self.assertEqual(self.workflow.read_source("prairie", "overdue")["resolved_by"], self.action)
        resumed = Workflow(self.state, self.source)
        resumed.execute_fixture("prairie", self.action)
        self.assertEqual(resumed.verify("prairie", self.action), "independently_verified")

    def test_wrong_digest_cannot_queue_action(self):
        with self.assertRaises(Conflict):
            self.workflow.approve("prairie", "fixture-approver", self.action, "wrong")
        self.assertEqual(self.receipt()["state"], "awaiting_approval")
