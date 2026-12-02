"""SSRF-hardened outbound webhook validator & deduplicated alert dispatcher."""
from __future__ import annotations

import hashlib
import ipaddress
import socket
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException, status

_BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal", "169.254.169.254", "0.0.0.0"}
_RECENT_DEDUP_KEYS: dict[str, datetime] = {}


def validate_webhook_url_ssrf(raw_url: str, *, resolve_dns: bool = False) -> dict[str, str]:
    """Reject non-HTTPS schemes, credentials in URLs, and loopback/private/link-local IPs."""
    parsed = urlparse(raw_url.strip())
    if parsed.scheme.lower() != "https":
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Webhook URL must use HTTPS")
    if parsed.username or parsed.password:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Embedded URL credentials forbidden")
    host = (parsed.hostname or "").strip().lower()
    if not host or host in _BLOCKED_HOSTNAMES or host.endswith(".local") or host.endswith(".internal"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="SSRF guard blocked internal/local hostname")

    def _check_ip(ip_str: str) -> None:
        addr = ipaddress.ip_address(ip_str)
        if (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_multicast
            or addr.is_reserved
            or addr.is_unspecified
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"SSRF guard blocked non-public IP {ip_str}")

    try:
        _check_ip(host)
    except ValueError:
        if resolve_dns:
            try:
                infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
                for info in infos:
                    _check_ip(info[4][0])
            except socket.gaierror as exc:
                raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Unable to resolve webhook host") from exc

    channel = (
        "discord"
        if "discord.com" in host
        else "telegram"
        if "telegram.org" in host
        else "slack"
        if "slack.com" in host
        else "generic_https"
    )
    return {"sanitized_host": host, "channel": channel}


def stage_alert_dispatch(
    *,
    tenant_id: str,
    webhook_url: str,
    event_type: str,
    summary: str,
    dedup_key: str,
) -> dict[str, Any]:
    """Validate target against SSRF, enforce idempotent deduplication, and seal alert payload."""
    target = validate_webhook_url_ssrf(webhook_url, resolve_dns=False)
    scoped_key = f"{tenant_id}:{dedup_key}"
    now = datetime.now(UTC)
    if scoped_key in _RECENT_DEDUP_KEYS:
        return {
            "status": "deduplicated_suppressed",
            "dedup_key": dedup_key,
            "channel": target["channel"],
            "host": target["sanitized_host"],
        }
    _RECENT_DEDUP_KEYS[scoped_key] = now
    payload_sha = hashlib.sha256(f"{scoped_key}:{event_type}:{summary}".encode("utf-8")).hexdigest()
    return {
        "status": "staged_verified_dry_run",
        "channel": target["channel"],
        "host": target["sanitized_host"],
        "event_type": event_type,
        "dedup_key": dedup_key,
        "payload_sha256": payload_sha,
        "queued_at": now.isoformat(),
    }
