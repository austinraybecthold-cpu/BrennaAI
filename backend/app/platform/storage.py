"""Tenant-scoped private file storage and local mail capture."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.platform.config import Settings
from backend.app.platform.interfaces import ProductKey
from backend.app.platform.models import StoredFileRecord

_SAFE_NAME = re.compile(r"[^A-Za-z0-9._-]+")


def _sanitize_filename(name: str) -> str:
    base = Path(name).name
    cleaned = _SAFE_NAME.sub("_", base).strip("._")
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid filename")
    return cleaned


def save_tenant_file(
    db: Session,
    settings: Settings,
    *,
    tenant_id: str,
    product: ProductKey,
    owner_id: str,
    filename: str,
    content: bytes,
) -> StoredFileRecord:
    safe_name = _sanitize_filename(filename)
    digest = hashlib.sha256(content).hexdigest()
    rel = Path(tenant_id) / product.value / f"{digest[:12]}_{safe_name}"
    dest = (settings.local_storage_path / rel).resolve()
    root = settings.local_storage_path.resolve()
    if root not in dest.parents:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid storage path")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)

    rec = StoredFileRecord(
        tenant_id=tenant_id,
        product=product.value,
        owner_id=owner_id,
        filename=safe_name,
        sha256=digest,
        size_bytes=len(content),
        storage_relpath=rel.as_posix(),
    )
    db.add(rec)
    db.flush()
    return rec


def read_tenant_file(
    db: Session,
    settings: Settings,
    *,
    file_id: str,
    tenant_id: str,
    product: ProductKey,
) -> tuple[StoredFileRecord, bytes]:
    rec = db.execute(
        select(StoredFileRecord).where(
            StoredFileRecord.id == file_id,
            StoredFileRecord.tenant_id == tenant_id,
            StoredFileRecord.product == product.value,
        )
    ).scalar_one_or_none()
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    target = (settings.local_storage_path / rec.storage_relpath).resolve()
    if not target.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored object missing")
    return rec, target.read_bytes()


class LocalMailCapture:
    """Captures outbound emails locally without contacting external SMTP servers."""

    def __init__(self) -> None:
        self.outbox: list[dict[str, str]] = []

    def send(self, *, tenant_id: str, to: str, subject: str, body: str) -> dict[str, str]:
        msg = {"tenant_id": tenant_id, "to": to, "subject": subject, "body": body}
        self.outbox.append(msg)
        return msg
