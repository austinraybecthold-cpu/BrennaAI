from datetime import UTC, datetime, timedelta
from itertools import combinations
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from reference_workflow.workflow import Denied, Workflow


class EntitlementChecks(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.workflow = Workflow(folder / "state.db", folder / "source.db")
        self.workflow.seed("tenant", "issue")
        self.now = datetime(2026, 12, 1, tzinfo=UTC)

    def test_all_eight_combinations_and_independent_cancellations(self):
        products = ("market", "treasury", "business_os")
        for count in range(4):
            for subset in combinations(products, count):
                with self.subTest(subscriptions=subset):
                    self.workflow.set_subscriptions("tenant", subset)
                    access = lambda product: self.workflow.can_access_product(
                        "tenant", "fixture-operator", product
                    )
                    self.assertEqual([p for p in products if access(p)], list(subset))
                    self.assertFalse(self.workflow.can_access_product("tenant", "outsider", "market"))
                    for cancelled in subset:
                        self.workflow.set_subscriptions("tenant", subset)
                        self.workflow.cancel_subscription("tenant", cancelled)
                        self.workflow.cancel_subscription("tenant", cancelled)
                        self.assertEqual(
                            [p for p in products if access(p)],
                            [p for p in subset if p != cancelled],
                        )

    def queue_action(self):
        action = self.workflow.propose("tenant", "fixture-operator", "issue", "key")
        receipt = self.workflow.receipt("tenant", "fixture-operator", action)
        self.workflow.approve("tenant", "fixture-approver", action, receipt["digest"], now=self.now)
        return action

    def assert_still_open(self):
        row = self.workflow.read_source("tenant", "issue")
        self.assertEqual(row["status"], "open")
        self.assertIsNone(row["resolved_by"])

    def test_expired_approval_blocks_effect_at_exact_boundary(self):
        action = self.queue_action()
        with self.assertRaisesRegex(Denied, "expired"):
            self.workflow.execute_fixture("tenant", action, now=self.now + timedelta(minutes=5))
        self.assert_still_open()

    def test_changed_policy_blocks_effect(self):
        action = self.queue_action()
        self.workflow.change_policy("tenant")
        with self.assertRaisesRegex(Denied, "stale"):
            self.workflow.execute_fixture("tenant", action, now=self.now)
        self.assert_still_open()

    def test_revoked_subscription_blocks_effect(self):
        action = self.queue_action()
        self.workflow.cancel_subscription("tenant", "business_os")
        with self.assertRaises(Denied):
            self.workflow.execute_fixture("tenant", action, now=self.now)
        self.assert_still_open()
