"""
CLI script to harvest credible scientific papers, books, and environmental reference articles
into MySQL (ranah_db.knowledge_documents) and Hybrid RAG index.

Usage:
    cd ranah-backend
    .\\.venv\\Scripts\\python.exe scripts/harvest_knowledge.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.database.session import SessionLocal, init_db
from app.main import _ensure_default_workspace
from app.services.knowledge_harvester import run_full_harvest
from app.services.runtime import runtime


def main() -> None:
    init_db()
    runtime.initialize()
    assert runtime.rag_engine is not None

    db = SessionLocal()
    try:
        proj = _ensure_default_workspace(db)
        # Backfill content_text for existing seed documents in MySQL too
        from app.database.models import KnowledgeDocument
        for doc in db.query(KnowledgeDocument).all():
            if not doc.content_text and doc.file_path and Path(doc.file_path).exists():
                doc.content_text = Path(doc.file_path).read_text(encoding="utf-8", errors="ignore")
                if not doc.title:
                    doc.title = doc.filename.replace("_", " ").replace(".md", "").title()
        db.commit()

        summary = run_full_harvest(db, runtime.rag_engine, proj.id, per_topic=12)
        print(json.dumps(summary, indent=2, ensure_ascii=False))
    finally:
        db.close()


if __name__ == "__main__":
    main()
