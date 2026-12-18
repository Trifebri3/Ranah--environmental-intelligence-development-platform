from __future__ import annotations

import sys
from pathlib import Path
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.main import app


def test_full_api_smoke():
    with TestClient(app) as client:
        # 1. Health & Overview
        r = client.get("/api/v1/health")
        assert r.status_code == 200
        assert r.json()["data"]["status"] == "healthy"

        r = client.get("/api/v1/overview")
        assert r.status_code == 200
        assert r.json()["data"]["counts"]["datasets"] >= 1

        # 2. Conversation & Message (Function Calling + PyTorch DL + RAG)
        conv = client.post("/api/v1/conversations", json={"title": "Pytest Smoke"}).json()["data"]
        msg = client.post(
            f"/api/v1/conversations/{conv['id']}/messages",
            json={"content": "Buatkan analisis DPSIR untuk masalah kekeringan desa"},
        )
        assert msg.status_code == 200
        data = msg.json()["data"]
        assert data["metadata"]["visual_payload"]["type"] == "systems_map"
        assert len(data["metadata"]["tool_calls"]) >= 2

        # 3. Scenario Simulation (PyTorch Risk ResNet + FCM)
        sim = client.post(
            "/api/v1/scenarios/simulate",
            json={
                "domain": "renewable_energy",
                "profile_type": "Water-Stressed Village",
                "horizon_years": 5,
                "intervention_strength": 0.75,
                "deltas": {"renewable_capacity_kw": 40.0, "waste_managed_pct": 25.0},
            },
        )
        assert sim.status_code == 200
        assert sim.json()["data"]["dl_prediction"]["risk_reduction"] > 0

        # 4. ML Models Metrics
        ml = client.get("/api/v1/ml/models")
        assert ml.status_code == 200
        assert "intent_domain_net" in ml.json()["data"]
        assert "env_risk_resnet" in ml.json()["data"]


def test_conversation_to_project_workspace_and_documents():
    with TestClient(app) as client:
        conv = client.post("/api/v1/conversations", json={"title": "Banjir Baleendah"}).json()["data"]
        cid = conv["id"]

        # Empty conversation cannot become a project
        empty = client.post("/api/v1/projects/from-conversation", json={"conversation_id": cid})
        assert empty.status_code == 404

        client.post(f"/api/v1/conversations/{cid}/messages", json={"content": "Buatkan analisis DPSIR untuk masalah banjir di Baleendah"})
        client.post(f"/api/v1/conversations/{cid}/messages", json={"content": "Rancang Theory of Change dan KPI untuk program banjir di Baleendah"})

        saved = client.post("/api/v1/projects/from-conversation", json={"conversation_id": cid})
        assert saved.status_code == 200
        proj = saved.json()["data"]
        assert proj["summary"]["has_map"] is True
        assert proj["summary"]["has_program"] is True

        # Saving again updates the same project instead of duplicating it
        again = client.post("/api/v1/projects/from-conversation", json={"conversation_id": cid}).json()["data"]
        assert again["id"] == proj["id"]

        for doc_type in ("tor", "proposal", "laporan"):
            doc = client.get(f"/api/v1/projects/{proj['id']}/document", params={"doc_type": doc_type})
            assert doc.status_code == 200
            assert "Theory of Change" in doc.json()["data"]["markdown"] or doc_type == "tor"

        bad = client.get(f"/api/v1/projects/{proj['id']}/document", params={"doc_type": "xyz"})
        assert bad.status_code == 400

        patched = client.patch(f"/api/v1/projects/{proj['id']}", json={"status": "Berjalan"})
        assert patched.json()["data"]["status"] == "Berjalan"

        assert client.delete(f"/api/v1/projects/{proj['id']}").status_code == 200
        assert client.delete(f"/api/v1/projects/{proj['id']}").status_code == 404


def test_scope_guards_refuse_out_of_domain_and_chat_casually():
    with TestClient(app) as client:
        cid = client.post("/api/v1/conversations", json={"title": "Guard"}).json()["data"]["id"]

        def ask(text):
            r = client.post(f"/api/v1/conversations/{cid}/messages", json={"content": text})
            return r.json()["data"]["content"].lower(), r.json()["data"]["metadata"]

        refused, _ = ask("Siapa pemenang Liga Champions tahun lalu?")
        assert "tidak dapat menjawab" in refused

        hello, meta = ask("Halo, apa kabar?")
        assert meta["provider"] == "internal_buddy_chat"
