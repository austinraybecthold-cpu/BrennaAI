"""Run the reference workflow in two disposable local databases."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from reference_workflow.workflow import Workflow


def main():
    with TemporaryDirectory() as directory:
        path = Path(directory)
        workflow = Workflow(path / "state.db", path / "fixture.db")
        tenant, issue, operator = "prairielink-fixture", "overdue-001", "fixture-operator"
        workflow.seed(tenant, issue)
        action = workflow.propose(tenant, operator, issue, "demo-001")
        digest = workflow.receipt(tenant, operator, action)["digest"]
        workflow.approve(tenant, "fixture-approver", action, digest)
        workflow.execute_fixture(tenant, action)
        workflow.verify(tenant, action)
        print(json.dumps(workflow.receipt(tenant, operator, action), indent=2))


if __name__ == "__main__":
    main()
