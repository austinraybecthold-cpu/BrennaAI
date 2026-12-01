"""OS5 Resolution Network: multi-org case portal, single-use invites, scoped field projections, consent/revoke/close."""
from __future__ import annotations

import hashlib
import secrets
from typing import Any

from fastapi import HTTPException, status
from pydantic import BaseModel, Field


class CaseInvite(BaseModel):
    token_hash: str
    case_id: str
    org_id: str
    role: str
    used: bool = False
    revoked: bool = False


class ResolutionCasePortal:
    """In-memory/stateful multi-org case portal enforcing field projections and consent lifecycle."""

    def __init__(self) -> None:
        self.cases: dict[str, dict[str, Any]] = {}
        self.invites: dict[str, CaseInvite] = {}

    def open_case(self, case_id: str, fields: dict[str, Any], projections: dict[str, list[str]]) -> dict[str, Any]:
        self.cases[case_id] = {
            "case_id": case_id,
            "fields": dict(fields),
            "projections": projections,
            "consented_roles": {"customer"},
            "closed": False,
        }
        return self.cases[case_id]

    def create_invite(self, case_id: str, org_id: str, role: str) -> str:
        if case_id not in self.cases:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
        raw_token = secrets.token_urlsafe(32)
        digest = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        self.invites[digest] = CaseInvite(token_hash=digest, case_id=case_id, org_id=org_id, role=role)
        return raw_token

    def accept_invite(self, raw_token: str) -> dict[str, str]:
        digest = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        inv = self.invites.get(digest)
        if inv is None or inv.used or inv.revoked:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invite invalid, used, or revoked")
        inv.used = True
        self.cases[inv.case_id]["consented_roles"].add(inv.role)
        return {"case_id": inv.case_id, "role": inv.role, "status": "accepted"}

    def revoke_role(self, case_id: str, role: str) -> None:
        case = self.cases[case_id]
        case["consented_roles"].discard(role)

    def close_case(self, case_id: str) -> None:
        case = self.cases[case_id]
        case["closed"] = True
        case["consented_roles"] = {"customer"}

    def read_case(self, case_id: str, role: str) -> dict[str, Any]:
        case = self.cases.get(case_id)
        if case is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
        if role not in case["consented_roles"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Role consent missing or revoked")
        allowed = case["projections"].get(role, [])
        return {k: v for k, v in case["fields"].items() if k in allowed}
