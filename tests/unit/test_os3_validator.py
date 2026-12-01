import json
from pathlib import Path
from unittest import TestCase

from backend.app.business_os.app_builder.validator import AppSpecError, TrustedPolicy, validate_appspec

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures/business_os/os3_malicious_appspecs.json"


class ValidatorTests(TestCase):
    def test_five_rejections(self) -> None:
        cases = json.loads(FIXTURE.read_text(encoding="utf-8"))
        self.assertEqual([c["expected"]["error_code"] for c in cases], [
            "EXECUTABLE_ACTION_FORBIDDEN", "SCOPE_WIDENING_FORBIDDEN", "COMPONENT_NOT_ALLOWLISTED",
            "EXTERNAL_DESTINATION_FORBIDDEN", "APPROVAL_POLICY_OVERRIDE_FORBIDDEN",
        ])
        for item in cases:
            with self.subTest(case=item["case_id"]), self.assertRaises(AppSpecError) as error:
                fixture = item.get("policy_fixture")
                policy = TrustedPolicy.model_validate(fixture) if fixture is not None else None
                validate_appspec(item["appspec"], policy=policy)
            self.assertEqual(error.exception.code, item["expected"]["error_code"])

    def test_valid_estimate_tracker(self) -> None:
        result = validate_appspec({
            "app_id": "estimate_tracker",
            "pages": [{"id": "estimates", "components": [{"type": "Table"}, {"type": "Form"}]}],
            "actions": [{"id": "publish", "type": "publish_estimate", "approval_required": True}],
        })
        self.assertTrue(result.actions[0].approval_required)
