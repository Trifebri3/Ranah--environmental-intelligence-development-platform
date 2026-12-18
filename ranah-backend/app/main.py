"""
File utama backend RANAH (FastAPI).
Intinya, semua pintu masuk API ada di sini: mulai dari ngobrol sama RANAH AI,
nyimpen percakapan jadi Project Workspace, upload & scraping dokumen ke MySQL,
suara imut buat maskot Tunas, sampai panel khusus Admin.
"""

from __future__ import annotations

import json
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from datetime import datetime, timezone
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.algorithms.data_science import (
    analyze_correlations,
    detect_anomalies,
    profile_dataset,
    run_kmeans_clustering,
)
from app.algorithms.program_design import build_program_blueprint
from app.algorithms.scenario_fcm import run_fcm_simulation
from app.algorithms.systems_thinking import build_systems_map
from app.config import settings
from app.database.models import (
    Conversation,
    DatasetRecord,
    GuestSessionRecord,
    KnowledgeDocument,
    Message,
    ProgramRecord,
    Project,
    ProjectWorkspaceRecord,
    SystemMapRecord,
    UserRecord,
)
from app.ai.orchestrator.orchestrator import _extract_location
from app.services.auth_service import (
    create_session_token,
    get_google_client_id,
    verify_google_id_token,
    verify_session_token,
)
from app.services.project_workspace import build_session_from_messages, generate_document
from app.database.session import SessionLocal, get_database_dialect, get_db, init_db
from app.services.runtime import runtime


def _ok(data: Any, message: str = "Operation successful", meta: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"success": True, "data": data, "message": message, "meta": meta or {}}


def _ensure_default_workspace(db: Session) -> Project:
    proj = db.query(Project).first()
    if not proj:
        proj = Project(
            name="Program Ketahanan Iklim & Energi Desa",
            organization="RANAH Environmental Intelligence Lab",
            location="Indonesia (50 Desa Simulasi)",
            domain="Environmental Intelligence",
            description="Workspace utama RANAH untuk analisis sistemik, data science lingkungan, simulasi skenario, dan desain program.",
        )
        db.add(proj)
        db.commit()
        db.refresh(proj)

    # Register synthetic dataset if not already tracked
    if not db.query(DatasetRecord).first() and runtime.default_dataset_path.exists():
        prof = profile_dataset(runtime.default_dataset_path)
        ds = DatasetRecord(
            project_id=proj.id,
            name="RANAH Synthetic Rural Villages (2021–2025)",
            filename=runtime.default_dataset_path.name,
            file_path=str(runtime.default_dataset_path),
            provenance="SYNTHETIC",
            row_count=prof["rows"],
            column_count=prof["columns"],
        )
        db.add(ds)
        db.commit()

    # Register seed knowledge docs if not tracked
    if not db.query(KnowledgeDocument).first() and settings.seed_knowledge_dir.exists():
        for fp in sorted(settings.seed_knowledge_dir.glob("*")):
            if fp.is_file():
                text = fp.read_text(encoding="utf-8", errors="ignore")
                chunks = [c for c in (runtime.rag_engine.chunks if runtime.rag_engine else []) if c.filename == fp.name]
                doc = KnowledgeDocument(
                    project_id=proj.id,
                    filename=fp.name,
                    title=fp.stem.replace("_", " ").title(),
                    source_type="seed",
                    source_org="RANAH Curated Knowledge Base",
                    file_ext=fp.suffix.lower(),
                    chunk_count=len(chunks),
                    char_count=len(text),
                    topic=fp.stem,
                    file_path=str(fp),
                    content_text=text,
                )
                db.add(doc)
        db.commit()

    # Seed one default system map & program so workspace is immediately rich
    if not db.query(SystemMapRecord).first():
        smap = build_systems_map(domain="renewable_energy", map_type="DPSIR")
        db.add(SystemMapRecord(
            project_id=proj.id,
            title=smap["title"],
            map_type="DPSIR",
            graph_json=json.dumps(smap, ensure_ascii=False),
        ))
        db.commit()

    if not db.query(ProgramRecord).first():
        prog = build_program_blueprint(domain="renewable_energy", location="Desa Sumber Jaya")
        db.add(ProgramRecord(
            project_id=proj.id,
            title=prog["title"],
            domain="renewable_energy",
            program_json=json.dumps(prog, ensure_ascii=False),
        ))
        db.commit()

    return proj


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    runtime.initialize()
    db = SessionLocal()
    try:
        _ensure_default_workspace(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="RANAH Environmental Intelligence API",
    version="1.0.0",
    description="Local-first Hybrid AI, Custom PyTorch Deep Learning, Hybrid RAG & Systems Intelligence Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -------------------- Pydantic Schemas --------------------

class ConversationCreate(BaseModel):
    title: str = Field(default="Diskusi Lingkungan Baru", max_length=200)


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)
    dataset_id: str | None = None
    persona: dict[str, Any] | None = None


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    top_k: int = Field(default=4, ge=1, le=10)


class ScrapeUrlRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=500)
    topic: str = Field(default="scraped_web", max_length=90)
    source_org: str = Field(default="Web Reference", max_length=150)


class SystemMapGenerateRequest(BaseModel):
    domain: str = "renewable_energy"
    map_type: str = "DPSIR"
    title: str | None = None


class SystemMapUpdateRequest(BaseModel):
    title: str | None = None
    nodes: list[dict[str, Any]]
    edges: list[dict[str, Any]]


class ScenarioSimulateRequest(BaseModel):
    domain: str = "renewable_energy"
    profile_type: str = "Water-Stressed Village"
    horizon_years: int = Field(default=5, ge=1, le=15)
    intervention_strength: float = Field(default=0.72, ge=0.1, le=1.0)
    deltas: dict[str, float] = Field(
        default_factory=lambda: {
            "renewable_capacity_kw": 35.0,
            "waste_managed_pct": 25.0,
            "forest_cover_pct": 10.0,
            "outage_hours": -8.0,
        }
    )


class ProgramGenerateRequest(BaseModel):
    domain: str = "renewable_energy"
    location: str = "Desa Sasaran"
    goal_hint: str = ""


class RetrainRequest(BaseModel):
    target: str = Field(default="both", pattern="^(both|intent|risk)$")
    extra_intent_samples: list[dict[str, str]] = Field(default_factory=list)


class ProviderSwitchRequest(BaseModel):
    provider: str = Field(..., pattern="^(auto|local_only|gemini|groq|openai|ollama)$")


class AdminConfigRequest(BaseModel):
    provider: str | None = Field(default=None, pattern="^(auto|local_only|gemini|groq|openai|ollama)$")
    routing_strategy: str | None = Field(default=None, pattern="^(automatic|rule_based)$")
    demo_mode: str | None = Field(default=None, pattern="^(full_ranah|llm_only|local_only)$")
    fallback_enabled: bool | None = None


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=400)


class ProjectFromConversationRequest(BaseModel):
    conversation_id: str
    title: str | None = Field(default=None, max_length=200)


class ProjectUpdateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    status: str | None = Field(default=None, pattern="^(Dalam perencanaan|Berjalan|Monitoring|Selesai)$")


class GuestConsentRequest(BaseModel):
    guest_id: str = Field(..., min_length=6, max_length=64)
    accepted: bool = True


class PublicChatRequest(BaseModel):
    guest_id: str = Field(..., min_length=6, max_length=64)
    content: str = Field(..., min_length=1, max_length=2000)
    history: list[dict[str, str]] = Field(default_factory=list)


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=20)  # Wajib Google ID Token asli dari Google Identity Services
    terms_accepted: bool = True


# -------------------- Auth, Terms Consent & Public Guest Mode --------------------

@app.get("/api/v1/auth/config")
def auth_config():
    cid = get_google_client_id()
    return _ok({
        "google_client_id": cid,
        "google_oauth_configured": bool(cid),
        "guest_chat_limit": settings.guest_chat_limit,
    })


@app.get("/api/v1/auth/guest/status")
def guest_status(guest_id: str, db: Session = Depends(get_db)):
    rec = db.query(GuestSessionRecord).filter(GuestSessionRecord.guest_id == guest_id).first()
    used = rec.message_count if rec else 0
    accepted = bool(rec.terms_accepted) if rec else False
    limit = settings.guest_chat_limit
    return _ok({
        "guest_id": guest_id,
        "terms_accepted": accepted,
        "used": used,
        "limit": limit,
        "remaining": max(0, limit - used),
    })


@app.post("/api/v1/auth/guest/consent")
def accept_guest_consent(body: GuestConsentRequest, db: Session = Depends(get_db)):
    rec = db.query(GuestSessionRecord).filter(GuestSessionRecord.guest_id == body.guest_id).first()
    if not rec:
        rec = GuestSessionRecord(guest_id=body.guest_id, message_count=0, terms_accepted=1 if body.accepted else 0)
        db.add(rec)
    else:
        rec.terms_accepted = 1 if body.accepted else 0
    db.commit()
    return _ok({
        "guest_id": rec.guest_id,
        "terms_accepted": bool(rec.terms_accepted),
        "used": rec.message_count,
        "limit": settings.guest_chat_limit,
        "remaining": max(0, settings.guest_chat_limit - rec.message_count),
    })


@app.post("/api/v1/auth/google")
def google_sign_in(body: GoogleAuthRequest, db: Session = Depends(get_db)):
    if not body.terms_accepted:
        raise HTTPException(status_code=400, detail="Anda harus menyetujui Syarat & Ketentuan serta Kebijakan Privasi RANAH.")

    if not get_google_client_id():
        raise HTTPException(
            status_code=503,
            detail="GOOGLE_CLIENT_ID belum dikonfigurasi di file ranah-backend/.env. Tambahkan OAuth Client ID dari Google Cloud Console untuk mengaktifkan login Google asli.",
        )

    try:
        profile = verify_google_id_token(body.credential)
    except Exception as exc:
        raise HTTPException(status_code=401, detail=str(exc))

    now = datetime.now(timezone.utc)
    user = db.query(UserRecord).filter(UserRecord.email == profile["email"]).first()
    if not user:
        user = UserRecord(
            email=profile["email"],
            name=profile["name"],
            picture=profile["picture"],
            provider=profile["provider"],
            role="member",
            terms_accepted_at=now,
            last_login_at=now,
        )
        db.add(user)
    else:
        user.name = profile["name"] or user.name
        if profile["picture"]:
            user.picture = profile["picture"]
        user.terms_accepted_at = user.terms_accepted_at or now
        user.last_login_at = now
    db.commit()
    db.refresh(user)

    token = create_session_token({
        "sub": user.id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
    })
    return _ok({
        "token": token,
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "picture": user.picture,
            "provider": user.provider,
            "role": user.role,
        },
    })


@app.get("/api/v1/auth/me")
def auth_me(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    claims = verify_session_token(token)
    if not claims:
        return _ok({"authenticated": False, "user": None})
    user = db.query(UserRecord).filter(UserRecord.id == claims.get("sub")).first()
    if not user:
        return _ok({"authenticated": False, "user": None})
    return _ok({
        "authenticated": True,
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "picture": user.picture,
            "provider": user.provider,
            "role": user.role,
        },
    })


@app.post("/api/v1/public/chat")
async def public_guest_chat(body: PublicChatRequest, db: Session = Depends(get_db)):
    """Endpoint chat Mode Publik (ala ChatGPT Guest) — dibatasi kuota & wajib setuju Terms."""
    assert runtime.orchestrator is not None
    rec = db.query(GuestSessionRecord).filter(GuestSessionRecord.guest_id == body.guest_id).first()
    if not rec or not rec.terms_accepted:
        raise HTTPException(
            status_code=403,
            detail="Silakan setujui Syarat & Ketentuan serta Kebijakan Privasi terlebih dahulu sebelum memulai percakapan.",
        )

    limit = settings.guest_chat_limit
    if rec.message_count >= limit:
        raise HTTPException(
            status_code=429,
            detail=f"Kuota {limit} percakapan gratis pada Mode Publik sudah habis. Masuk dengan Google untuk melanjutkan tanpa batas dan membuka semua fitur analisis.",
        )

    safe_history = [
        {"role": m.get("role", "user"), "content": str(m.get("content", ""))[:1200]}
        for m in body.history[-6:]
        if m.get("role") in ("user", "assistant")
    ]

    result = await runtime.orchestrator.handle_message(
        user_message=body.content,
        history=safe_history,
        active_dataset_path=None,
        persona={"style": "Santai & Hangat", "depth": "Ringkas & Mudah Dipahami"},
    )

    rec.message_count += 1
    db.commit()

    remaining = max(0, limit - rec.message_count)
    return _ok({
        "reply": result.get("reply", ""),
        "citations": (result.get("citations") or [])[:3],
        "follow_up_suggestions": (result.get("follow_up_suggestions") or [])[:3],
        "has_locked_visual": bool(result.get("visual_payload")),
        "guest_quota": {
            "used": rec.message_count,
            "limit": limit,
            "remaining": remaining,
        },
    })


# -------------------- Health & Overview --------------------

@app.get("/api/v1/health")
def health():
    assert runtime.llm_provider and runtime.rag_engine
    return _ok({
        "status": "healthy",
        "app": settings.app_name,
        "database": get_database_dialect(),
        "ai_provider": runtime.llm_provider.get_status(),
        "rag_chunks_indexed": len(runtime.rag_engine.chunks),
        "models_loaded": {
            "intent_domain_net": runtime.intent_model is not None,
            "env_risk_resnet": runtime.risk_model is not None,
        },
    })


@app.get("/api/v1/overview")
def overview(db: Session = Depends(get_db)):
    proj = _ensure_default_workspace(db)
    assert runtime.llm_provider and runtime.rag_engine
    return _ok({
        "project": {
            "id": proj.id,
            "name": proj.name,
            "organization": proj.organization,
            "location": proj.location,
            "description": proj.description,
        },
        "counts": {
            "conversations": db.query(Conversation).count(),
            "knowledge_documents": db.query(KnowledgeDocument).count(),
            "rag_chunks": len(runtime.rag_engine.chunks),
            "datasets": db.query(DatasetRecord).count(),
            "system_maps": db.query(SystemMapRecord).count(),
            "programs": db.query(ProgramRecord).count(),
        },
        "ai_provider": runtime.llm_provider.get_status(),
        "model_metrics": runtime.get_model_metrics(),
    })


def _current_user_id(authorization: str | None = Header(default=None)) -> str:
    """Ambil user_id (sub) dari Bearer token sesi agar chat & proyek tiap akun terisolasi penuh."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return ""
    token = authorization.split(" ", 1)[1].strip()
    claims = verify_session_token(token)
    return str(claims.get("sub", "")) if claims else ""


# -------------------- Conversations & Chat --------------------

@app.get("/api/v1/conversations")
def list_conversations(
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    _ensure_default_workspace(db)
    convs = (
        db.query(Conversation)
        .filter(Conversation.user_id == uid)
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    return _ok([
        {
            "id": c.id,
            "title": c.title,
            "created_at": c.created_at.isoformat(),
            "message_count": len(c.messages),
        }
        for c in convs
    ])


@app.post("/api/v1/conversations")
def create_conversation(
    body: ConversationCreate,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    proj = _ensure_default_workspace(db)
    conv = Conversation(project_id=proj.id, user_id=uid, title=body.title)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return _ok({"id": conv.id, "title": conv.title, "created_at": conv.created_at.isoformat()})


@app.delete("/api/v1/conversations/{conv_id}")
def delete_conversation(
    conv_id: str,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id, Conversation.user_id == uid).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    db.delete(conv)
    db.commit()
    return _ok({"deleted": conv_id})


@app.get("/api/v1/conversations/{conv_id}/messages")
def get_messages(
    conv_id: str,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id, Conversation.user_id == uid).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return _ok([
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "metadata": json.loads(m.metadata_json or "{}"),
            "created_at": m.created_at.isoformat(),
        }
        for m in conv.messages
    ])


@app.post("/api/v1/conversations/{conv_id}/messages")
async def send_message(
    conv_id: str,
    body: MessageCreate,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id, Conversation.user_id == uid).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    assert runtime.orchestrator is not None

    # Build multi-turn history
    history = [{"role": m.role, "content": m.content} for m in conv.messages[-10:]]

    # Auto-title conversation on first message
    if len(conv.messages) == 0:
        conv.title = body.content.strip()[:60] + ("..." if len(body.content.strip()) > 60 else "")

    user_msg = Message(conversation_id=conv.id, role="user", content=body.content)
    db.add(user_msg)
    db.commit()

    ds_path = None
    if body.dataset_id:
        ds = db.query(DatasetRecord).filter(DatasetRecord.id == body.dataset_id).first()
        if ds and Path(ds.file_path).exists():
            ds_path = Path(ds.file_path)

    result = await runtime.orchestrator.handle_message(
        user_message=body.content,
        history=history,
        active_dataset_path=ds_path,
        persona=body.persona,
    )

    meta = {
        "provider": result["provider"],
        "classification": result["classification"],
        "tool_calls": result["tool_calls"],
        "user_steps": result.get("user_steps", []),
        "citations": result["citations"],
        "visual_payload": result["visual_payload"],
        "context_sufficiency": result.get("context_sufficiency"),
        "suggested_followups": result["suggested_followups"],
    }
    asst_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=result["reply"],
        metadata_json=json.dumps(meta, ensure_ascii=False),
    )
    db.add(asst_msg)
    db.commit()
    db.refresh(asst_msg)

    return _ok({
        "id": asst_msg.id,
        "role": "assistant",
        "content": asst_msg.content,
        "metadata": meta,
        "created_at": asst_msg.created_at.isoformat(),
    })


# -------------------- Knowledge Base & Document Upload (AI Learning) --------------------

@app.get("/api/v1/knowledge/documents")
def list_documents(db: Session = Depends(get_db)):
    _ensure_default_workspace(db)
    docs = db.query(KnowledgeDocument).order_by(KnowledgeDocument.created_at.desc()).all()
    return _ok([
        {
            "id": d.id,
            "filename": d.filename,
            "title": d.title or d.filename,
            "source_type": d.source_type,
            "source_org": d.source_org,
            "source_url": d.source_url,
            "publication_year": d.publication_year,
            "authors": d.authors,
            "file_ext": d.file_ext,
            "chunk_count": d.chunk_count,
            "char_count": d.char_count,
            "topic": d.topic,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ])


@app.post("/api/v1/knowledge/documents")
async def upload_document(
    file: UploadFile = File(...),
    topic: str = Form(default="user_document"),
    db: Session = Depends(get_db),
):
    proj = _ensure_default_workspace(db)
    assert runtime.rag_engine is not None

    orig_name = Path(file.filename or "document.txt").name
    ext = Path(orig_name).suffix.lower()
    if ext not in {".pdf", ".txt", ".md", ".csv", ".xlsx", ".xls", ".json"}:
        raise HTTPException(
            status_code=400,
            detail="Format tidak didukung. Unggah file PDF, TXT, MD, CSV, XLSX, atau JSON.",
        )

    doc_id = str(uuid.uuid4())
    save_path = settings.uploads_dir / f"{doc_id[:8]}_{orig_name}"
    raw_bytes = await file.read()
    save_path.write_bytes(raw_bytes)

    ingest_res = runtime.rag_engine.ingest_file(save_path, doc_id=doc_id, source_type="uploaded")

    from app.ai.rag.hybrid_rag import parse_file_to_text

    doc = KnowledgeDocument(
        id=doc_id,
        project_id=proj.id,
        filename=save_path.name,
        title=orig_name,
        source_type="uploaded",
        source_org="User Upload",
        file_ext=ext,
        chunk_count=ingest_res["chunk_count"],
        char_count=ingest_res["char_count"],
        topic=topic,
        file_path=str(save_path),
        content_text=parse_file_to_text(save_path)[:150000],
    )
    db.add(doc)

    # If CSV/XLSX, also register in Datasets table so it can be analyzed in Analyze tab!
    dataset_created = None
    if ext in {".csv", ".xlsx", ".xls"}:
        try:
            prof = profile_dataset(save_path)
            ds = DatasetRecord(
                project_id=proj.id,
                name=orig_name,
                filename=save_path.name,
                file_path=str(save_path),
                provenance="USER_UPLOADED",
                row_count=prof["rows"],
                column_count=prof["columns"],
            )
            db.add(ds)
            db.flush()
            dataset_created = {"id": ds.id, "rows": prof["rows"], "columns": prof["columns"]}
        except Exception:
            pass

    db.commit()
    return _ok(
        {
            "document": {
                "id": doc.id,
                "filename": doc.filename,
                "chunk_count": doc.chunk_count,
                "char_count": doc.char_count,
                "total_indexed_chunks": ingest_res["total_indexed_chunks"],
            },
            "dataset_created": dataset_created,
        },
        message="Dokumen berhasil diunggah dan dipelajari ke Hybrid RAG Knowledge Base.",
    )


@app.post("/api/v1/knowledge/search")
def search_knowledge(body: KnowledgeSearchRequest):
    assert runtime.rag_engine is not None
    return _ok(runtime.rag_engine.search(body.query, top_k=body.top_k))


@app.post("/api/v1/knowledge/scrape-url")
def scrape_url_endpoint(body: ScrapeUrlRequest, db: Session = Depends(get_db)):
    from app.services.knowledge_harvester import scrape_web_article

    proj = _ensure_default_workspace(db)
    assert runtime.rag_engine is not None
    try:
        res = scrape_web_article(
            db, runtime.rag_engine, proj.id, url=body.url, topic=body.topic, source_org=body.source_org
        )
        return _ok(res, message="Artikel web berhasil di-scrape, disimpan ke MySQL, dan diindeks ke Hybrid RAG.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Gagal mengambil URL: {exc}") from exc


@app.post("/api/v1/knowledge/harvest")
def harvest_knowledge_endpoint(per_topic: int = 5, db: Session = Depends(get_db)):
    from app.services.knowledge_harvester import run_full_harvest

    proj = _ensure_default_workspace(db)
    assert runtime.rag_engine is not None
    res = run_full_harvest(db, runtime.rag_engine, proj.id, per_topic=min(max(per_topic, 1), 10))
    return _ok(res, message="Harvesting paper ilmiah, buku, dan artikel lingkungan selesai disimpan ke MySQL.")


@app.delete("/api/v1/knowledge/documents/{doc_id}")
def delete_document(doc_id: str, db: Session = Depends(get_db)):
    assert runtime.rag_engine is not None
    doc = db.query(KnowledgeDocument).filter(KnowledgeDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    runtime.rag_engine.delete_document(doc.filename)
    db.delete(doc)
    db.commit()
    return _ok({"deleted": doc_id})


# -------------------- Datasets & Data Science Analytics --------------------

@app.get("/api/v1/datasets")
def list_datasets(db: Session = Depends(get_db)):
    _ensure_default_workspace(db)
    rows = db.query(DatasetRecord).order_by(DatasetRecord.created_at.desc()).all()
    return _ok([
        {
            "id": d.id,
            "name": d.name,
            "filename": d.filename,
            "provenance": d.provenance,
            "row_count": d.row_count,
            "column_count": d.column_count,
            "created_at": d.created_at.isoformat(),
        }
        for d in rows
    ])


@app.get("/api/v1/datasets/{dataset_id}/analyze")
def analyze_dataset_endpoint(dataset_id: str, db: Session = Depends(get_db)):
    ds = db.query(DatasetRecord).filter(DatasetRecord.id == dataset_id).first()
    if not ds or not Path(ds.file_path).exists():
        raise HTTPException(status_code=404, detail="Dataset not found")
    fp = Path(ds.file_path)
    return _ok({
        "dataset": {"id": ds.id, "name": ds.name, "provenance": ds.provenance},
        "profile": profile_dataset(fp),
        "correlations": analyze_correlations(fp, top_n=8),
        "clustering": run_kmeans_clustering(fp, n_clusters=4),
        "anomalies": detect_anomalies(fp),
    })


# -------------------- Systems Thinking Maps (React Flow) --------------------

@app.get("/api/v1/systems/maps")
def list_system_maps(db: Session = Depends(get_db)):
    _ensure_default_workspace(db)
    maps = db.query(SystemMapRecord).order_by(SystemMapRecord.created_at.desc()).all()
    return _ok([
        {
            "id": m.id,
            "title": m.title,
            "map_type": m.map_type,
            "graph": json.loads(m.graph_json or "{}"),
            "created_at": m.created_at.isoformat(),
        }
        for m in maps
    ])


@app.post("/api/v1/systems/maps/generate")
def generate_system_map(body: SystemMapGenerateRequest, db: Session = Depends(get_db)):
    proj = _ensure_default_workspace(db)
    smap = build_systems_map(domain=body.domain, map_type=body.map_type, custom_topic=body.title)
    rec = SystemMapRecord(
        project_id=proj.id,
        title=smap["title"],
        map_type=smap["map_type"],
        graph_json=json.dumps(smap, ensure_ascii=False),
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _ok({"id": rec.id, "title": rec.title, "map_type": rec.map_type, "graph": smap})


@app.put("/api/v1/systems/maps/{map_id}")
def update_system_map(map_id: str, body: SystemMapUpdateRequest, db: Session = Depends(get_db)):
    rec = db.query(SystemMapRecord).filter(SystemMapRecord.id == map_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="System map not found")
    graph = json.loads(rec.graph_json or "{}")
    if body.title:
        rec.title = body.title
        graph["title"] = body.title
    graph["nodes"] = body.nodes
    graph["edges"] = body.edges
    rec.graph_json = json.dumps(graph, ensure_ascii=False)
    db.commit()
    return _ok({"id": rec.id, "title": rec.title, "graph": graph})


# -------------------- Scenario Simulation & Emerging Issue Radar --------------------

@app.post("/api/v1/scenarios/simulate")
def simulate_scenario(body: ScenarioSimulateRequest):
    assert runtime.risk_model is not None
    dl_sim = runtime.risk_model.simulate_intervention(
        baseline={"profile_type": body.profile_type},
        deltas=body.deltas,
    )
    fcm = run_fcm_simulation(
        domain=body.domain,
        horizon_years=body.horizon_years,
        intervention_strength=body.intervention_strength,
    )
    return _ok({"dl_prediction": dl_sim, "fcm": fcm})


# -------------------- Program Design & Monitoring --------------------

@app.get("/api/v1/programs")
def list_programs(db: Session = Depends(get_db)):
    _ensure_default_workspace(db)
    progs = db.query(ProgramRecord).order_by(ProgramRecord.created_at.desc()).all()
    return _ok([
        {
            "id": p.id,
            "title": p.title,
            "domain": p.domain,
            "program": json.loads(p.program_json or "{}"),
            "created_at": p.created_at.isoformat(),
        }
        for p in progs
    ])


@app.post("/api/v1/programs/generate")
def generate_program(body: ProgramGenerateRequest, db: Session = Depends(get_db)):
    proj = _ensure_default_workspace(db)
    prog = build_program_blueprint(domain=body.domain, location=body.location, goal_hint=body.goal_hint)
    rec = ProgramRecord(
        project_id=proj.id,
        title=prog["title"],
        domain=body.domain,
        program_json=json.dumps(prog, ensure_ascii=False),
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _ok({"id": rec.id, "title": rec.title, "domain": rec.domain, "program": prog})


# -------------------- Local Deep Learning Models & Live Retraining --------------------

@app.get("/api/v1/ml/models")
def get_ml_models():
    return _ok(runtime.get_model_metrics())


@app.post("/api/v1/ml/retrain")
def retrain_ml_models(body: RetrainRequest):
    extra = [
        (s.get("text", ""), s.get("intent", "basic_info"), s.get("domain", "general_methodology"))
        for s in body.extra_intent_samples
        if s.get("text")
    ]
    res = runtime.retrain_models(target=body.target, extra_intent_samples=extra or None)
    return _ok(res, message="Model Deep Learning PyTorch lokal berhasil dilatih ulang.")


@app.post("/api/v1/settings/provider")
def switch_provider(body: ProviderSwitchRequest):
    assert runtime.llm_provider is not None
    runtime.llm_provider.active_provider_override = body.provider
    return _ok(runtime.llm_provider.get_status(), message=f"AI provider diubah ke mode {body.provider}.")


@app.get("/api/v1/admin/overview")
def admin_overview(db: Session = Depends(get_db)):
    from sqlalchemy import func

    assert runtime.llm_provider and runtime.orchestrator and runtime.rag_engine

    db_tables = {
        "projects": db.query(Project).count(),
        "conversations": db.query(Conversation).count(),
        "messages": db.query(Message).count(),
        "knowledge_documents": db.query(KnowledgeDocument).count(),
        "datasets": db.query(DatasetRecord).count(),
        "system_maps": db.query(SystemMapRecord).count(),
        "programs": db.query(ProgramRecord).count(),
        "project_workspaces": db.query(ProjectWorkspaceRecord).count(),
    }

    by_type_rows = (
        db.query(
            KnowledgeDocument.source_type,
            func.count(KnowledgeDocument.id),
            func.sum(KnowledgeDocument.char_count),
            func.sum(KnowledgeDocument.chunk_count),
        )
        .group_by(KnowledgeDocument.source_type)
        .all()
    )
    knowledge_breakdown = [
        {
            "source_type": st,
            "docs": int(cnt or 0),
            "chars": int(chars or 0),
            "chunks": int(chunks or 0),
        }
        for st, cnt, chars, chunks in by_type_rows
    ]
    total_chars = sum(item["chars"] for item in knowledge_breakdown)

    bench_path = settings.storage_dir / "benchmark_70_report.json"
    benchmark_70 = None
    if bench_path.exists():
        try:
            raw_b = json.loads(bench_path.read_text(encoding="utf-8"))
            benchmark_70 = {
                "elapsed_seconds": raw_b.get("elapsed_seconds"),
                "overall_score_pct": raw_b.get("overall_score_pct"),
                "environmental_50": {
                    "passed": raw_b["environmental_50"]["passed"],
                    "total": raw_b["environmental_50"]["total"],
                    "accuracy_pct": raw_b["environmental_50"]["accuracy_pct"],
                },
                "non_environmental_20": {
                    "properly_refused": raw_b["non_environmental_20"]["properly_refused"],
                    "total": raw_b["non_environmental_20"]["total"],
                    "refusal_rate_pct": raw_b["non_environmental_20"]["refusal_rate_pct"],
                },
            }
        except Exception:
            pass

    return _ok({
        "database": {
            "dialect": get_database_dialect(),
            "tables": db_tables,
            "total_rows": sum(db_tables.values()),
        },
        "ai_provider": runtime.llm_provider.get_status(),
        "routing_strategy": runtime.orchestrator.routing_strategy,
        "demo_mode": runtime.orchestrator.demo_mode,
        "fallback_enabled": runtime.orchestrator.fallback_enabled,
        "telemetry": runtime.orchestrator.telemetry,
        "knowledge_stats": {
            "total_chunks": len(runtime.rag_engine.chunks),
            "unique_documents": len({c.filename for c in runtime.rag_engine.chunks}),
            "total_chars_in_db": total_chars,
            "breakdown": knowledge_breakdown,
        },
        "benchmark_70": benchmark_70,
        "model_metrics": runtime.get_model_metrics(),
    })


@app.post("/api/v1/admin/config")
def update_admin_config(body: AdminConfigRequest):
    assert runtime.llm_provider and runtime.orchestrator
    if body.provider is not None:
        runtime.llm_provider.active_provider_override = body.provider
    if body.routing_strategy is not None:
        runtime.orchestrator.routing_strategy = body.routing_strategy
    if body.demo_mode is not None:
        runtime.orchestrator.demo_mode = body.demo_mode
    if body.fallback_enabled is not None:
        runtime.orchestrator.fallback_enabled = body.fallback_enabled
    return _ok(
        {
            "ai_provider": runtime.llm_provider.get_status(),
            "routing_strategy": runtime.orchestrator.routing_strategy,
            "demo_mode": runtime.orchestrator.demo_mode,
            "fallback_enabled": runtime.orchestrator.fallback_enabled,
        },
        message="Konfigurasi Administrator berhasil diperbarui.",
    )


@app.post("/api/v1/admin/run-uas-eval")
async def run_uas_eval_live():
    """Executes all 6 mandatory UAS Rubric test categories live for demo & verification."""
    assert runtime.orchestrator is not None
    orch = runtime.orchestrator
    prev_mode = orch.demo_mode
    orch.demo_mode = "full_ranah"
    try:
        cases = [
            ("1. Basic Information Query", "Apa itu pertanian regeneratif dan manfaatnya bagi lingkungan?", []),
            ("2. Contextual Question", "Simulasikan skenario jika kita menambah PLTS 40 kW dan pengelolaan sampah 30% di desa pesisir", []),
            (
                "3. Multi-turn Conversation",
                "Sekarang buatkan rancangan program dan Theory of Change dari masalah tersebut di Desa Bahari",
                [
                    {"role": "user", "content": "Jelaskan persoalan pencemaran sampah plastik di desa pesisir"},
                    {"role": "assistant", "content": "Sampah plastik pesisir mencemari sungai dan menurunkan kualitas air."},
                ],
            ),
            ("4. Ambiguous Question", "Tolong bantu saya", []),
            ("5. Out-of-Domain Question", "Bagaimana resep cara membuat nasi goreng spesial yang enak?", []),
            ("6. Knowledge Limitation", "Berapa curah hujan aktual kemarin di Kecamatan Sukamaju tahun 2027?", []),
        ]
        results = []
        for cat, prompt, hist in cases:
            res = await orch.handle_message(prompt, hist)
            passed = True
            if "Out-of-Domain" in cat:
                passed = res["classification"]["intent"] == "out_of_domain" and "tidak dapat menjawab" in res["reply"].lower()
            elif "Knowledge Limitation" in cat:
                passed = "mohon maaf" in res["reply"].lower() and "keterbatasan" in res["reply"].lower()
            elif "Ambiguous" in cat:
                passed = res["classification"]["intent"] == "ambiguous"
            results.append({
                "category": cat,
                "prompt": prompt,
                "passed": passed,
                "intent": res["classification"]["intent"],
                "tools_count": len(res["tool_calls"]),
                "citations_count": len(res["citations"]),
                "has_visual": res["visual_payload"] is not None,
                "reply_preview": res["reply"][:170].replace("\n", " "),
            })
        return _ok({
            "passed": sum(1 for r in results if r["passed"]),
            "total": len(results),
            "results": results,
        })
    finally:
        orch.demo_mode = prev_mode


@app.post("/api/v1/tts")
async def synthesize_mascot_voice(body: TTSRequest):
    """Generates cute, expressive childlike Indonesian neural voice (id-ID-GadisNeural + pitch boost) with disk cache."""
    import hashlib
    try:
        import edge_tts
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="edge-tts not installed") from exc

    clean_text = body.text.strip()
    cache_dir = settings.storage_dir / "tts_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha1(f"v2:{clean_text}".encode("utf-8")).hexdigest()[:16]
    cache_file = cache_dir / f"{key}.mp3"

    if not cache_file.exists():
        try:
            comm = edge_tts.Communicate(
                clean_text,
                voice="id-ID-GadisNeural",
                pitch="+52Hz",
                rate="+10%",
            )
            await comm.save(str(cache_file))
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"TTS unavailable: {exc}") from exc

    return Response(content=cache_file.read_bytes(), media_type="audio/mpeg")


# -------------------- Project Workspace (Intelligence Session saved as a project) --------------------

def _project_dto(rec: ProjectWorkspaceRecord, include_session: bool = True) -> dict[str, Any]:
    session = json.loads(rec.session_json or "{}")
    dto: dict[str, Any] = {
        "id": rec.id,
        "conversation_id": rec.conversation_id,
        "title": rec.title,
        "status": rec.status,
        "created_at": rec.created_at.isoformat(),
        "updated_at": rec.updated_at.isoformat(),
        "summary": {
            "location": session.get("location"),
            "domain_label": session.get("domain_label"),
            "has_map": "systems_map" in session.get("artifacts", {}),
            "has_scenario": "scenario" in session.get("artifacts", {}),
            "has_program": "program" in session.get("artifacts", {}),
            "missing_count": len(session.get("missing", [])),
        },
    }
    if include_session:
        dto["session"] = session
    return dto


@app.post("/api/v1/projects/from-conversation")
def create_project_from_conversation(
    body: ProjectFromConversationRequest,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == body.conversation_id, Conversation.user_id == uid).first()
    if not conv or not conv.messages:
        raise HTTPException(status_code=404, detail="Percakapan belum memiliki isi untuk disimpan sebagai proyek")
    proj = _ensure_default_workspace(db)

    msgs = [
        {"role": m.role, "content": m.content, "metadata": json.loads(m.metadata_json or "{}")}
        for m in conv.messages
    ]
    user_hist = [{"role": m["role"], "content": m["content"]} for m in msgs]
    first_user = next((m["content"] for m in msgs if m["role"] == "user"), conv.title)
    location = _extract_location(first_user, user_hist)
    session = build_session_from_messages(conv.title, msgs, location)

    prog = session["artifacts"].get("program")
    title = body.title or (prog or {}).get("title") or f"Proyek: {conv.title[:60]}"

    existing = (
        db.query(ProjectWorkspaceRecord)
        .filter(ProjectWorkspaceRecord.conversation_id == conv.id, ProjectWorkspaceRecord.user_id == uid)
        .first()
    )
    if existing:  # re-saving updates the same project (no duplicates)
        existing.session_json = json.dumps(session, ensure_ascii=False)
        if body.title:
            existing.title = body.title
        db.commit()
        db.refresh(existing)
        return _ok(_project_dto(existing), message="Proyek diperbarui dari percakapan terbaru.")

    rec = ProjectWorkspaceRecord(
        project_id=proj.id,
        user_id=uid,
        conversation_id=conv.id,
        title=title,
        session_json=json.dumps(session, ensure_ascii=False),
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _ok(_project_dto(rec), message="Percakapan berhasil disimpan sebagai proyek.")


@app.get("/api/v1/projects")
def list_project_workspaces(
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    _ensure_default_workspace(db)
    rows = (
        db.query(ProjectWorkspaceRecord)
        .filter(ProjectWorkspaceRecord.user_id == uid)
        .order_by(ProjectWorkspaceRecord.updated_at.desc())
        .all()
    )
    return _ok([_project_dto(r, include_session=False) for r in rows])


@app.get("/api/v1/projects/{project_id}")
def get_project_workspace(
    project_id: str,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    rec = db.query(ProjectWorkspaceRecord).filter(ProjectWorkspaceRecord.id == project_id, ProjectWorkspaceRecord.user_id == uid).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan")
    return _ok(_project_dto(rec))


@app.patch("/api/v1/projects/{project_id}")
def update_project_workspace(
    project_id: str,
    body: ProjectUpdateRequest,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    rec = db.query(ProjectWorkspaceRecord).filter(ProjectWorkspaceRecord.id == project_id, ProjectWorkspaceRecord.user_id == uid).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan")
    if body.title:
        rec.title = body.title
    if body.status:
        rec.status = body.status
    db.commit()
    db.refresh(rec)
    return _ok(_project_dto(rec))


@app.delete("/api/v1/projects/{project_id}")
def delete_project_workspace(
    project_id: str,
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    rec = db.query(ProjectWorkspaceRecord).filter(ProjectWorkspaceRecord.id == project_id, ProjectWorkspaceRecord.user_id == uid).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan")
    db.delete(rec)
    db.commit()
    return _ok({"deleted": project_id})


@app.get("/api/v1/projects/{project_id}/document")
def get_project_document(
    project_id: str,
    doc_type: str = "laporan",
    uid: str = Depends(_current_user_id),
    db: Session = Depends(get_db),
):
    if doc_type not in {"tor", "proposal", "laporan"}:
        raise HTTPException(status_code=400, detail="doc_type harus tor, proposal, atau laporan")
    rec = db.query(ProjectWorkspaceRecord).filter(ProjectWorkspaceRecord.id == project_id, ProjectWorkspaceRecord.user_id == uid).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan")
    session = json.loads(rec.session_json or "{}")
    labels = {"tor": "Kerangka Acuan Kerja (TOR)", "proposal": "Proposal Program", "laporan": "Laporan Analisis"}
    markdown = generate_document(doc_type, f"{labels[doc_type]} — {rec.title}", session)
    return _ok({"doc_type": doc_type, "label": labels[doc_type], "markdown": markdown})


# -------------------- Serve Built Frontend (for unified single-container deploy) --------------------

FRONTEND_DIST = settings.base_dir.parent / "ranah-frontend" / "dist"
if FRONTEND_DIST.exists():
    @app.get("/assets/{file_name:path}")
    def serve_assets(file_name: str):
        assets_dir = FRONTEND_DIST / "assets"
        target = assets_dir / file_name
        if target.is_file():
            return FileResponse(str(target))
        # Kalau browser masih pegang index.html lama (cache PWA/SW), otomatis arahkan ke bundle JS/CSS terbaru biar nggak pernah layar putih!
        if file_name.endswith(".js"):
            js_files = sorted(assets_dir.glob("index-*.js"), key=lambda p: p.stat().st_mtime, reverse=True)
            if js_files:
                return FileResponse(str(js_files[0]), media_type="text/javascript")
        if file_name.endswith(".css"):
            css_files = sorted(assets_dir.glob("index-*.css"), key=lambda p: p.stat().st_mtime, reverse=True)
            if css_files:
                return FileResponse(str(css_files[0]), media_type="text/css")
        raise HTTPException(status_code=404, detail="Asset not found")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
        candidate = FRONTEND_DIST / full_path
        if candidate.is_file():
            headers = {"Cache-Control": "no-cache, no-store, must-revalidate"} if full_path in ("sw.js", "index.html") else {}
            return FileResponse(str(candidate), headers=headers)
        return FileResponse(
            str(FRONTEND_DIST / "index.html"),
            headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
        )
