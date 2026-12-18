"""
Pengaturan koneksi database RANAH (utama pakai MySQL ranah_db, bisa juga SQLite buat testing).
Otomatis bikin database utf8mb4 biar emoji seperti 🌱 aman tersimpan, plus auto-migrasi
kolom baru kalau tabel sudah ada sebelumnya.
"""

from __future__ import annotations

from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings


class Base(DeclarativeBase):
    pass


def _normalize_db_url(raw_url: str) -> tuple[str, dict]:
    url = raw_url.strip()
    if url.startswith("sqlite:///"):
        db_rel = url.replace("sqlite:///", "")
        db_path = Path(db_rel)
        if not db_path.is_absolute():
            db_path = settings.base_dir / db_path
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{db_path.as_posix()}", {"connect_args": {"check_same_thread": False}}

    # Automatically normalize mysql:// -> mysql+pymysql:// and ensure utf8mb4 charset
    if url.startswith("mysql://"):
        url = url.replace("mysql://", "mysql+pymysql://", 1)

    if url.startswith("mysql+pymysql://"):
        if "charset=" not in url.lower():
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}charset=utf8mb4"
        return url, {
            "pool_pre_ping": True,
            "pool_recycle": 1800,
            "pool_size": 5,
            "max_overflow": 10,
        }

    return url, {"pool_pre_ping": True}


def _ensure_mysql_database_exists(db_url: str) -> None:
    """Create the target MySQL database with utf8mb4 if it does not exist yet."""
    if not db_url.startswith("mysql+pymysql://"):
        return
    try:
        import pymysql

        parsed = make_url(db_url)
        db_name = parsed.database
        if not db_name:
            return
        conn = pymysql.connect(
            host=parsed.host or "127.0.0.1",
            port=int(parsed.port or 3306),
            user=parsed.username or "root",
            password=parsed.password or "",
            charset="utf8mb4",
            autocommit=True,
        )
        try:
            with conn.cursor() as cur:
                safe_name = db_name.replace("`", "")
                cur.execute(
                    f"CREATE DATABASE IF NOT EXISTS `{safe_name}` "
                    "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
        finally:
            conn.close()
    except Exception:
        # If user has managed cloud MySQL where DB already exists & CREATE DATABASE is restricted, continue safely
        pass


effective_url, engine_kwargs = _normalize_db_url(settings.database_url)
engine = create_engine(effective_url, future=True, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_knowledge_columns() -> None:
    """Safely add new full-text & bibliographic columns to existing knowledge_documents table."""
    from sqlalchemy import inspect

    insp = inspect(engine)
    if "knowledge_documents" not in insp.get_table_names():
        return
    existing = {c["name"] for c in insp.get_columns("knowledge_documents")}
    is_mysql = effective_url.startswith("mysql")
    long_type = "LONGTEXT" if is_mysql else "TEXT"
    additions = [
        ("title", "VARCHAR(300) DEFAULT ''"),
        ("source_org", "VARCHAR(200) DEFAULT 'RANAH Knowledge Base'"),
        ("source_url", "VARCHAR(500) DEFAULT ''"),
        ("publication_year", "VARCHAR(20) DEFAULT ''"),
        ("authors", "VARCHAR(300) DEFAULT ''"),
        ("content_text", f"{long_type}"),
    ]
    with engine.begin() as conn:
        for col, col_def in additions:
            if col not in existing:
                conn.execute(text(f"ALTER TABLE knowledge_documents ADD COLUMN {col} {col_def}"))


def _migrate_user_isolation_columns() -> None:
    """Pastikan tabel conversations & project_workspaces punya kolom user_id agar data tiap akun terisolasi."""
    from sqlalchemy import inspect

    insp = inspect(engine)
    tables = set(insp.get_table_names())
    with engine.begin() as conn:
        for tbl in ("conversations", "project_workspaces"):
            if tbl in tables:
                existing = {c["name"] for c in insp.get_columns(tbl)}
                if "user_id" not in existing:
                    conn.execute(text(f"ALTER TABLE {tbl} ADD COLUMN user_id VARCHAR(64) DEFAULT ''"))


def init_db() -> None:
    from app.database import models  # noqa: F401

    _ensure_mysql_database_exists(effective_url)
    Base.metadata.create_all(bind=engine)
    _migrate_knowledge_columns()
    _migrate_user_isolation_columns()


def get_database_dialect() -> str:
    return urlparse(effective_url).scheme.split("+")[0]
