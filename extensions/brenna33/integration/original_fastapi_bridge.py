"""Copy into the original project only after reviewing its current auth/schema.

Mount instruction (deliberate manual edit, not applied by this bundle):
    from integration.original_fastapi_bridge import app33
    app.mount("/research33", app33)

Every request uses original authenticated identity and original CSRF checks.
Never substitute caller-controlled tenant headers for this dependency.
"""

from typing import Any

from backend.app.auth import current_user
from fastapi import Depends

from brenna33.api import create_app
from brenna33.service import Actor


async def original_actor(user: dict[str, Any] = Depends(current_user)) -> Actor:
    # Original prebuild used one user UUID as tenant. Review team-workspace mapping
    # if Antigravity has since introduced organizations.
    tenant = str(user.get("tenant_id") or user["user_id"])
    role = "owner" if user.get("role") == "admin" else "analyst"
    return Actor(tenant, str(user["user_id"]), role)


app33 = create_app(actor_dependency=original_actor)
