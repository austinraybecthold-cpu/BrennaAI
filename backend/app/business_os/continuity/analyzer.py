"""Continuity graph over trusted opaque IDs and organizational role codes."""
from collections import deque
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

Code = Annotated[str, StringConstraints(pattern=r"^[A-Za-z][A-Za-z0-9_-]{0,63}$")]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Node(Record):
    id: Code
    owner_role: Code
    backup_owner_roles: tuple[Code, ...]
    runbook_ref: Code

    @model_validator(mode="after")
    def validate_backups(self) -> "Node":
        if self.owner_role in self.backup_owner_roles:
            raise ValueError("An owner cannot back up their own role")
        return self


class Edge(Record):
    from_node: Code
    to_node: Code


class Graph(Record):
    process_id: Code
    nodes: tuple[Node, ...]
    edges: tuple[Edge, ...]


class Absence(Record):
    node_id: Code
    blocked_nodes: tuple[Code, ...]
    suggested_backup_roles: tuple[Code, ...]


class OfflinePack(Record):
    graph: Graph
    single_points_of_failure: tuple[Absence, ...]


def analyze(graph: Graph, *, allowed_roles: frozenset[str],
            allowed_runbooks: frozenset[str], allowed_node_ids: frozenset[str],
            allowed_process_ids: frozenset[str]) -> OfflinePack:
    nodes = {node.id: node for node in graph.nodes}
    if graph.process_id not in allowed_process_ids or not nodes.keys() <= allowed_node_ids:
        raise ValueError("Only catalog process and node identifiers are exportable")
    if len(nodes) != len(graph.nodes):
        raise ValueError("Duplicate graph node")
    children: dict[str, list[str]] = {node_id: [] for node_id in nodes}
    for node in graph.nodes:
        if not {node.owner_role, *node.backup_owner_roles} <= allowed_roles:
            raise ValueError("Only catalog roles are exportable")
        if node.runbook_ref not in allowed_runbooks:
            raise ValueError("Only catalog runbook references are exportable")
    for edge in graph.edges:
        if edge.from_node not in nodes or edge.to_node not in nodes:
            raise ValueError("Edge refers to an unknown node")
        children[edge.from_node].append(edge.to_node)

    failures: list[Absence] = []
    for node in graph.nodes:
        if node.backup_owner_roles:
            continue
        blocked = _reachable(node.id, children)
        unavailable = {nodes[node_id].owner_role for node_id in blocked}
        candidates = {role for step in graph.nodes if step.id != node.id
                      for role in (step.owner_role, *step.backup_owner_roles)}
        failures.append(Absence(node_id=node.id, blocked_nodes=blocked,
                                suggested_backup_roles=tuple(sorted(candidates - unavailable))))
    return OfflinePack(graph=graph, single_points_of_failure=tuple(failures))


def _reachable(start: str, children: dict[str, list[str]]) -> tuple[str, ...]:
    queue = deque([start])
    seen = {start}
    ordered: list[str] = []
    while queue:
        node_id = queue.popleft()
        ordered.append(node_id)
        for child in children[node_id]:
            if child not in seen:
                seen.add(child)
                queue.append(child)
    return tuple(ordered)
