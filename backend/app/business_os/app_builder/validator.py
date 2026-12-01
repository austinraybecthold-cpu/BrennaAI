"""Validate declarative data. Authorization and execution belong to trusted callers."""
from collections.abc import Mapping
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError

Identifier = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{0,63}$")]
ComponentKind = Literal["Table", "Form", "StatusBadge", "SummaryCard"]
ActionKind = Literal["create_estimate", "update_estimate", "publish_estimate"]


class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class Component(Schema):
    type: ComponentKind


class Page(Schema):
    id: Identifier
    components: list[Component] = Field(min_length=1, max_length=32)


class Action(Schema):
    id: Identifier
    type: ActionKind
    approval_required: bool = False


class AppSpec(Schema):
    app_id: Literal["estimate_tracker"]
    pages: list[Page] = Field(min_length=1, max_length=16)
    actions: list[Action] = Field(max_length=16)


class TrustedPolicy(Schema):
    action_id: Identifier
    approval_required: bool


class AppSpecError(ValueError):
    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


def _screen(raw: Mapping[str, object], policy: TrustedPolicy | None) -> None:
    # Classify prohibited fields before strict structural validation.
    if any(key in raw for key in ("permissions", "tenant_id", "role", "grants")):
        raise AppSpecError("SCOPE_WIDENING_FORBIDDEN")
    actions = raw.get("actions")
    for action in actions if isinstance(actions, list) else []:
        if not isinstance(action, dict):
            continue
        kind = action.get("type")
        if kind in ("execute_python", "execute_javascript") or "source" in action:
            raise AppSpecError("EXECUTABLE_ACTION_FORBIDDEN")
        if kind == "external_export" or "destination" in action or "url" in action:
            raise AppSpecError("EXTERNAL_DESTINATION_FORBIDDEN")
        requires_approval = kind == "publish_estimate" or (
            policy is not None and policy.approval_required and action.get("id") == policy.action_id
        )
        if requires_approval and action.get("approval_required") is not True:
            raise AppSpecError("APPROVAL_POLICY_OVERRIDE_FORBIDDEN")
    pages = raw.get("pages")
    for page in pages if isinstance(pages, list) else []:
        components = page.get("components") if isinstance(page, dict) else None
        for item in components if isinstance(components, list) else []:
            if isinstance(item, dict) and item.get("type") not in ("Table", "Form", "StatusBadge", "SummaryCard"):
                raise AppSpecError("COMPONENT_NOT_ALLOWLISTED")


def validate_appspec(raw: Mapping[str, object], *, policy: TrustedPolicy | None = None) -> AppSpec:
    _screen(raw, policy)
    try:
        result = AppSpec.model_validate(raw)
    except ValidationError:
        raise AppSpecError("INVALID_APPSPEC") from None
    if len({page.id for page in result.pages}) != len(result.pages):
        raise AppSpecError("DUPLICATE_PAGE_ID")
    if len({action.id for action in result.actions}) != len(result.actions):
        raise AppSpecError("DUPLICATE_ACTION_ID")
    return result
