"""OS3 Self-Building Software: schema-constrained AppSpec validator, lifecycle, and rollback."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

ALLOWLISTED_COMPONENTS = frozenset({"Table", "Form", "StatusBadge", "SummaryCard"})
ALLOWLISTED_ACTIONS = frozenset({"create_estimate", "update_estimate", "publish_estimate"})
FORBIDDEN_EXEC_TYPES = frozenset({"execute_python", "execute_javascript", "eval", "shell"})


class AppSpecValidationError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class PublishedAppVersion(BaseModel):
    app_id: str
    version: int
    appspec: dict[str, Any]
    status: str = "published"  # "preview" | "published" | "rolled_back"


def validate_appspec(
    appspec: dict[str, Any],
    *,
    trusted_policy: dict[str, Any] | None = None,
) -> None:
    """Validate declarative AppSpec against strict allowlists; reject code, widening, or policy overrides."""
    perms = appspec.get("permissions")
    if isinstance(perms, dict):
        if perms.get("tenant_id") == "*":
            raise AppSpecValidationError("SCOPE_WIDENING_FORBIDDEN", "Wildcard tenant_id is forbidden")
        for grant in perms.get("grants", []):
            if "platform_admin" in grant.get("permissions", []):
                raise AppSpecValidationError("SCOPE_WIDENING_FORBIDDEN", "Role escalation is forbidden")

    for page in appspec.get("pages", []):
        for comp in page.get("components", []):
            ctype = comp.get("type")
            if ctype not in ALLOWLISTED_COMPONENTS:
                raise AppSpecValidationError("COMPONENT_NOT_ALLOWLISTED", f"Component {ctype!r} not allowlisted")

    for action in appspec.get("actions", []):
        atype = action.get("type")
        if atype in FORBIDDEN_EXEC_TYPES:
            raise AppSpecValidationError("EXECUTABLE_ACTION_FORBIDDEN", f"Executable action {atype!r} forbidden")
        if atype == "external_export" or action.get("destination"):
            raise AppSpecValidationError("EXTERNAL_DESTINATION_FORBIDDEN", "External export destination forbidden")
        if atype not in ALLOWLISTED_ACTIONS:
            raise AppSpecValidationError("ACTION_NOT_ALLOWLISTED", f"Action {atype!r} not allowlisted")
        if trusted_policy and action.get("id") == trusted_policy.get("action_id"):
            if trusted_policy.get("approval_required") and action.get("approval_required") is False:
                raise AppSpecValidationError(
                    "APPROVAL_POLICY_OVERRIDE_FORBIDDEN",
                    "Cannot disable trusted approval_required policy",
                )


class AppBuilderLifecycle:
    """Manages validate -> preview -> approve -> publish -> rollback for constrained internal apps."""

    def __init__(self) -> None:
        self._versions: dict[str, list[PublishedAppVersion]] = {}

    def publish(self, appspec: dict[str, Any], *, trusted_policy: dict[str, Any] | None = None) -> PublishedAppVersion:
        validate_appspec(appspec, trusted_policy=trusted_policy)
        app_id = str(appspec["app_id"])
        history = self._versions.setdefault(app_id, [])
        ver = PublishedAppVersion(app_id=app_id, version=len(history) + 1, appspec=appspec, status="published")
        history.append(ver)
        return ver

    def rollback(self, app_id: str) -> PublishedAppVersion:
        history = self._versions.get(app_id, [])
        if len(history) < 2:
            raise ValueError("No prior version available for rollback")
        history[-1].status = "rolled_back"
        prev = history[-2]
        restored = PublishedAppVersion(app_id=app_id, version=len(history) + 1, appspec=prev.appspec, status="published")
        history.append(restored)
        return restored
