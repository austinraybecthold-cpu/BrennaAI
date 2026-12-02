from typing import Any, Protocol


class EventStore(Protocol):
    def read(self, tenant: str, stream: str | None = None) -> list[dict[str, Any]]: ...
    def append(
        self,
        tenant: str,
        stream: str,
        actor: str,
        kind: str,
        data: dict[str, Any],
        expected_version: int,
    ) -> dict[str, Any]: ...
    def verify(self, tenant: str) -> bool: ...
