"""OS4 Continuity Twin: process graph, SPOF detection, absence simulation, and PII-free runbook export."""
from __future__ import annotations

from collections import defaultdict, deque
from typing import Any

from pydantic import BaseModel, Field


class SPOFReport(BaseModel):
    node_id: str
    owner_role: str
    blocked_nodes: list[str]
    suggested_backup_role: str


def detect_single_points_of_failure(process: dict[str, Any]) -> list[SPOFReport]:
    nodes = {n["id"]: n for n in process["nodes"]}
    adj: dict[str, list[str]] = defaultdict(list)
    for edge in process["edges"]:
        adj[edge["from"]].append(edge["to"])

    reports: list[SPOFReport] = []
    for nid, node in nodes.items():
        if not node.get("backup_owner_roles"):
            blocked: list[str] = []
            seen: set[str] = set()
            q = deque([nid])
            while q:
                cur = q.popleft()
                if cur in seen:
                    continue
                seen.add(cur)
                blocked.append(cur)
                for nxt in adj.get(cur, []):
                    q.append(nxt)
            reports.append(
                SPOFReport(
                    node_id=nid,
                    owner_role=node["owner_role"],
                    blocked_nodes=blocked,
                    suggested_backup_role=f"{node['owner_role']}_backup",
                )
            )
    return reports


def export_offline_continuity_pack(process: dict[str, Any]) -> dict[str, Any]:
    """Export role-based runbook pack with zero personal names, emails, or compensation data."""
    return {
        "process_id": process["process_id"],
        "nodes": [
            {
                "id": n["id"],
                "owner_role": n["owner_role"],
                "backup_owner_roles": n.get("backup_owner_roles", []),
                "runbook_ref": n["runbook_ref"],
            }
            for n in process["nodes"]
        ],
        "spofs": [r.model_dump() for r in detect_single_points_of_failure(process)],
    }
