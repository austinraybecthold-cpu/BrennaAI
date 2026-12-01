"""Record real FastAPI responses into frontend/src/demo/fixtures.json for the static Firebase demo build.

Run from repo root:  .\\.venv\\Scripts\\python.exe scripts\\capture_demo_fixtures.py
Re-run whenever backend logic changes so the hosted demo mirrors the real engine.
"""
from __future__ import annotations

import itertools
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient

from backend.app.main import create_app

SRC = ROOT / "frontend" / "src"


def _extract_template(path: Path, const_name: str) -> str:
    text = path.read_text(encoding="utf-8")
    match = re.search(rf"const {const_name} = `(.*?)`;", text, re.S)
    if not match:
        raise SystemExit(f"Could not find {const_name} in {path}")
    return match.group(1)


def main() -> None:
    client = TestClient(create_app())
    boot = client.post("/api/v1/platform/demo/bootstrap").json()
    h = {"Authorization": f"Bearer {boot['token']}"}
    fx: dict[str, object] = {}

    os1_csv = _extract_template(SRC / "components" / "BusinessOsWorkspace.tsx", "SAMPLE_OS1_CSV")
    fx["immune_sample"] = client.post(
        "/api/v1/business-os/immune/ingest",
        headers=h,
        json={"csv_text": os1_csv, "as_of": "2026-12-01T12:00:00Z"},
    ).json()

    fx["decision_lab_sample"] = client.post(
        "/api/v1/business-os/decision-lab/hire-vs-automate",
        headers=h,
        json={
            "horizon_months": 12,
            "hire_setup_cost": "1000.00",
            "hire_monthly_cost": "3000.00",
            "automation_setup_cost": "5000.00",
            "automation_monthly_cost": "500.00",
        },
    ).json()

    good_spec = {
        "app_id": "estimate_tracker",
        "pages": [{"id": "estimates", "components": [{"type": "Table"}, {"type": "Form"}]}],
        "actions": [{"id": "publish", "type": "publish_estimate", "approval_required": True}],
    }
    fx["appspec_publish_v1"] = client.post("/api/v1/business-os/app-builder/publish", headers=h, json={"appspec": good_spec}).json()
    bad = client.post(
        "/api/v1/business-os/app-builder/publish",
        headers=h,
        json={"appspec": {"app_id": "estimate_tracker", "actions": [{"id": "bad", "type": "execute_python", "source": "2+2"}]}},
    )
    fx["appspec_malicious"] = {"status": bad.status_code, "detail": bad.json().get("detail")}

    fx["continuity"] = client.post(
        "/api/v1/business-os/continuity/analyze",
        headers=h,
        json={
            "graph": {
                "process_id": "RESTORATION_DISPATCH",
                "nodes": [
                    {"id": "intake", "owner_role": "intake_coordinator", "backup_owner_roles": ["intake_backup"], "runbook_ref": "RB-TEST-01"},
                    {"id": "authorize", "owner_role": "operations_approver", "backup_owner_roles": [], "runbook_ref": "RB-TEST-02"},
                    {"id": "dispatch", "owner_role": "dispatcher", "backup_owner_roles": ["dispatch_backup"], "runbook_ref": "RB-TEST-03"},
                    {"id": "verify", "owner_role": "quality_reviewer", "backup_owner_roles": ["quality_backup"], "runbook_ref": "RB-TEST-04"},
                ],
                "edges": [
                    {"from_node": "intake", "to_node": "authorize"},
                    {"from_node": "authorize", "to_node": "dispatch"},
                    {"from_node": "dispatch", "to_node": "verify"},
                ],
            },
            "allowed_roles": ["intake_coordinator", "intake_backup", "operations_approver", "dispatcher", "dispatch_backup", "quality_reviewer", "quality_backup"],
            "allowed_runbooks": ["RB-TEST-01", "RB-TEST-02", "RB-TEST-03", "RB-TEST-04"],
            "allowed_node_ids": ["intake", "authorize", "dispatch", "verify"],
            "allowed_process_ids": ["RESTORATION_DISPATCH"],
        },
    ).json()

    replay_body = {
        "periods": [
            {"gross_return": "0.025", "turnover": "1.0", "baseline_return": "0.01"},
            {"gross_return": "-0.005", "turnover": "1.0", "baseline_return": "0.00"},
        ],
        "fee_bps": "5",
        "slippage_bps": "2",
        "periods_per_year": 252,
    }
    fx["replay"] = client.post("/api/v1/market/replay/run", headers=h, json=replay_body).json()
    fx["walk_forward"] = client.post(
        "/api/v1/market/ml/walk-forward",
        headers=h,
        json={
            "train_end": "2026-10-01T00:00:00Z",
            "test_start": "2026-10-02T00:00:00Z",
            "replay": {
                "periods": [
                    {"gross_return": "0.022", "turnover": "1.0", "baseline_return": "0.009"},
                    {"gross_return": "0.011", "turnover": "0.8", "baseline_return": "0.005"},
                ],
                "fee_bps": "5",
                "slippage_bps": "2",
                "periods_per_year": 252,
            },
        },
    ).json()

    fx["assets"] = client.get("/api/v1/market/assets", headers=h).json()
    fx["pit_events"] = {
        cutoff: client.get(f"/api/v1/market/pit-events?as_of={cutoff}", headers=h).json()
        for cutoff in ("2026-11-30T00:00:00Z", "2026-12-01T12:00:00Z", "2026-12-04T00:00:00Z")
    }

    products = ["market", "treasury", "business_os"]
    quotes: dict[str, object] = {}
    for n in range(1, 4):
        for combo in itertools.combinations(products, n):
            key = ",".join(sorted(combo))
            quotes[key] = client.get(f"/api/v1/platform/billing/quote?products={','.join(combo)}").json()
    fx["billing_quotes"] = quotes

    twin_csv = _extract_template(SRC / "components" / "TreasuryWorkspace.tsx", "SAMPLE_OBLIGATIONS_CSV")
    twin_params = {
        "depeg": {
            "start_offset_seconds": 3600,
            "duration_seconds": 21600,
            "shocked_price_usd_micros": 870000,
            "minimum_settlement_price_usd_micros": 950000,
            "recovered_price_usd_micros": 1000000,
        },
        "settlement_delay": {
            "start_offset_seconds": 0,
            "baseline_confirmation_seconds": 30,
            "stressed_confirmation_seconds": 14400,
            "observation_deadline_seconds": 900,
        },
        "rpc_outage": {
            "start_offset_seconds": 0,
            "outage_seconds": 600,
            "primary_rpc_failure_bps": 10000,
            "fallback_rpc_failure_bps": 0,
            "request_timeout_seconds": 5,
            "primary_attempt_limit": 2,
            "retry_backoff_seconds": 2,
            "fallback_confirmation_seconds": 30,
        },
    }
    fx["twin"] = {
        sid: client.post(
            "/api/v1/treasury/twin/run",
            headers=h,
            json={
                "csv_text": twin_csv,
                "asset": {"id": "TEST_USDC_6DEC", "network": "local_simulation", "decimals": 6, "reference_price_usd_micros": 1000000},
                "scenario_id": sid,
                "parameters": params,
            },
        ).json()
        for sid, params in twin_params.items()
    }

    fx["rehearsal_report"] = client.get("/api/v1/treasury/policy/rehearsal-report", headers=h).json()
    fx["ledger_entries"] = client.get("/api/v1/treasury/ledger/entries", headers=h).json()
    fx["os5_views"] = client.get("/api/v1/business-os/resolution/RESTORE-TEST-01/views", headers=h).json()
    fx["os5_views_revoked"] = client.post(
        "/api/v1/business-os/resolution/RESTORE-TEST-01/observer-consent?active=false", headers=h
    ).json()
    client.post("/api/v1/business-os/resolution/RESTORE-TEST-01/observer-consent?active=true", headers=h)

    # Shape samples for stateful flows (the browser simulator reproduces these).
    prop = client.post(
        "/api/v1/platform/actions",
        headers=h,
        json={
            "product": "business_os",
            "target": "issue:LEAD-001",
            "payload": {"action": "assign_followup"},
            "purpose": "Resolve LEAD-001 from Business Immune System",
            "side_effect_class": "internal_reversible",
            "idempotency_key": "fixture-lead-001",
        },
    ).json()
    appr = client.post(
        f"/api/v1/platform/actions/{prop['id']}/approve",
        headers=h,
        json={"payload_hash": prop["payload_hash"], "source_versions": {"csv": "os1_property_services"}, "ttl_seconds": 300},
    ).json()
    fx["action_sample"] = {"propose": prop, "approve": appr}
    fx["os7_receipts_sample"] = client.get("/api/v1/business-os/proof/receipts", headers=h).json()

    out = SRC / "demo" / "fixtures.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(fx, indent=2), encoding="utf-8")
    print(f"Wrote {out} ({out.stat().st_size} bytes)")
    print(json.dumps({k: fx[k] for k in ("decision_lab_sample", "appspec_publish_v1", "appspec_malicious", "action_sample", "os7_receipts_sample")}, indent=2))


if __name__ == "__main__":
    main()
