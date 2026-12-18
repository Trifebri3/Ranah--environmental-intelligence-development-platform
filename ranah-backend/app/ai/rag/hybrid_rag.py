"""
Mesin pencari pengetahuan RANAH (Hybrid RAG).
Cara kerjanya: dokumen PDF, Markdown, TXT, CSV, XLSX, atau JSON yang masuk
dipotong-potong (chunking) biar rapi, lalu dicari pakai dua cara sekaligus:
  1. BM25 (cocok buat kata kunci persis seperti 'Baleendah' atau 'PLTS')
  2. TF-IDF Vector Cosine Similarity (cocok buat makna/frasa)
Hasil keduanya digabung pakai Reciprocal Rank Fusion (RRF) biar sitasinya akurat,
dan ada penanda knowledge_gap supaya RANAH jujur minta maaf kalau datanya memang belum ada.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from pypdf import PdfReader
from rank_bm25 import BM25Okapi
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


@dataclass
class Chunk:
    chunk_id: str
    doc_id: str
    filename: str
    source_type: str
    section: str
    text: str


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-zA-Z0-9_]+", text.lower())


def parse_file_to_text(file_path: Path) -> str:
    """Extract clean text from PDF, MD, TXT, CSV, XLSX, or JSON."""
    ext = file_path.suffix.lower()
    if ext in {".md", ".txt"}:
        return file_path.read_text(encoding="utf-8", errors="ignore")
    if ext == ".pdf":
        reader = PdfReader(str(file_path))
        pages = []
        for idx, page in enumerate(reader.pages, start=1):
            content = (page.extract_text() or "").strip()
            if content:
                pages.append(f"[Halaman {idx}]\n{content}")
        return "\n\n".join(pages)
    if ext == ".csv":
        df = pd.read_csv(file_path)
        summary = [
            f"Dataset CSV: {file_path.name} ({len(df)} baris, {len(df.columns)} kolom).",
            f"Kolom: {', '.join(df.columns.tolist())}.",
            "Ringkasan Statistik Numerik:\n" + df.describe(include=[np.number]).round(2).to_string(),
            "Contoh 5 Baris Pertama:\n" + df.head(5).to_string(index=False),
        ]
        return "\n\n".join(summary)
    if ext in {".xlsx", ".xls"}:
        df = pd.read_excel(file_path)
        summary = [
            f"Dataset Excel: {file_path.name} ({len(df)} baris, {len(df.columns)} kolom).",
            f"Kolom: {', '.join(df.columns.tolist())}.",
            "Ringkasan Statistik Numerik:\n" + df.describe(include=[np.number]).round(2).to_string(),
            "Contoh 5 Baris Pertama:\n" + df.head(5).to_string(index=False),
        ]
        return "\n\n".join(summary)
    if ext == ".json":
        raw = json.loads(file_path.read_text(encoding="utf-8", errors="ignore"))
        return json.dumps(raw, indent=2, ensure_ascii=False)[:25000]
    return file_path.read_text(encoding="utf-8", errors="ignore")


def chunk_text(
    text: str,
    doc_id: str,
    filename: str,
    source_type: str = "uploaded",
    chunk_size: int = 650,
    overlap: int = 120,
) -> list[Chunk]:
    """Split text into overlapping chunks preserving markdown headings when present."""
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    chunks: list[Chunk] = []
    current_section = "Umum"
    buffer = ""
    idx = 0

    for para in paragraphs:
        if para.startswith("#"):
            first_line = para.splitlines()[0]
            current_section = first_line.lstrip("#").strip()[:65]
        if len(buffer) + len(para) + 2 <= chunk_size:
            buffer = f"{buffer}\n\n{para}".strip()
        else:
            if buffer:
                idx += 1
                chunks.append(
                    Chunk(
                        chunk_id=f"{doc_id}::c{idx}",
                        doc_id=doc_id,
                        filename=filename,
                        source_type=source_type,
                        section=current_section,
                        text=buffer,
                    )
                )
            # Keep tail overlap
            tail = buffer[-overlap:] if len(buffer) > overlap else buffer
            buffer = f"{tail}\n\n{para}".strip() if tail else para

    if buffer:
        idx += 1
        chunks.append(
            Chunk(
                chunk_id=f"{doc_id}::c{idx}",
                doc_id=doc_id,
                filename=filename,
                source_type=source_type,
                section=current_section,
                text=buffer,
            )
        )
    return chunks


class HybridRAGEngine:
    """Combines BM25 lexical search + TF-IDF n-gram vector cosine similarity via RRF."""

    def __init__(self, index_path: Path):
        self.index_path = index_path
        self.chunks: list[Chunk] = []
        self.bm25: BM25Okapi | None = None
        self.vectorizer: TfidfVectorizer | None = None
        self.tfidf_matrix = None
        self._load_index()

    def _load_index(self) -> None:
        if self.index_path.exists():
            data = json.loads(self.index_path.read_text(encoding="utf-8"))
            self.chunks = [Chunk(**item) for item in data]
            self._rebuild_retrievers()

    def _save_index(self) -> None:
        self.index_path.parent.mkdir(parents=True, exist_ok=True)
        payload = [
            {
                "chunk_id": c.chunk_id,
                "doc_id": c.doc_id,
                "filename": c.filename,
                "source_type": c.source_type,
                "section": c.section,
                "text": c.text,
            }
            for c in self.chunks
        ]
        self.index_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    def _rebuild_retrievers(self) -> None:
        if not self.chunks:
            self.bm25 = None
            self.vectorizer = None
            self.tfidf_matrix = None
            return
        tokenized = [_tokenize(c.text + " " + c.section + " " + c.filename) for c in self.chunks]
        self.bm25 = BM25Okapi(tokenized)
        self.vectorizer = TfidfVectorizer(
            lowercase=True,
            ngram_range=(1, 2),
            sublinear_tf=True,
            max_features=8000,
        )
        self.tfidf_matrix = self.vectorizer.fit_transform(
            [f"{c.filename} {c.section} {c.text}" for c in self.chunks]
        )

    def ingest_file(
        self, file_path: Path, doc_id: str, source_type: str = "uploaded"
    ) -> dict[str, Any]:
        # Remove existing chunks for same doc_id or filename if re-ingesting
        self.chunks = [
            c for c in self.chunks if c.doc_id != doc_id and c.filename != file_path.name
        ]
        text = parse_file_to_text(file_path)
        new_chunks = chunk_text(text, doc_id=doc_id, filename=file_path.name, source_type=source_type)
        self.chunks.extend(new_chunks)
        self._rebuild_retrievers()
        self._save_index()
        return {
            "doc_id": doc_id,
            "filename": file_path.name,
            "chunk_count": len(new_chunks),
            "char_count": len(text),
            "total_indexed_chunks": len(self.chunks),
        }

    def ingest_seed_folder(self, seed_dir: Path) -> int:
        if not seed_dir.exists():
            return 0
        existing_files = {c.filename for c in self.chunks}
        count = 0
        for fp in sorted(seed_dir.glob("*")):
            if fp.is_file() and fp.name not in existing_files:
                self.ingest_file(fp, doc_id=f"seed-{fp.stem}", source_type="seed")
                count += 1
        return count

    def delete_document(self, filename: str) -> None:
        self.chunks = [c for c in self.chunks if c.filename != filename]
        self._rebuild_retrievers()
        self._save_index()

    def search(self, query: str, top_k: int = 4) -> dict[str, Any]:
        if not self.chunks or self.bm25 is None or self.vectorizer is None or self.tfidf_matrix is None:
            return {"results": [], "knowledge_gap": True, "max_score": 0.0}

        q_tokens = _tokenize(query)
        bm25_scores = self.bm25.get_scores(q_tokens) if q_tokens else np.zeros(len(self.chunks))
        q_vec = self.vectorizer.transform([query])
        vec_scores = cosine_similarity(q_vec, self.tfidf_matrix)[0]

        # Normalize both scores to [0, 1]
        bm25_norm = bm25_scores / (bm25_scores.max() + 1e-9) if bm25_scores.max() > 0 else bm25_scores
        vec_norm = vec_scores / (vec_scores.max() + 1e-9) if vec_scores.max() > 0 else vec_scores

        # Reciprocal Rank Fusion + raw cosine relevance
        bm25_rank = np.argsort(-bm25_scores)
        vec_rank = np.argsort(-vec_scores)
        rrf = np.zeros(len(self.chunks))
        k_rrf = 60.0
        for rank, idx in enumerate(bm25_rank):
            rrf[idx] += 1.0 / (k_rrf + rank + 1)
        for rank, idx in enumerate(vec_rank):
            rrf[idx] += 1.0 / (k_rrf + rank + 1)

        combined = 0.45 * vec_scores + 0.35 * bm25_norm * (vec_scores.max() + 0.15) + 0.20 * (rrf / (rrf.max() + 1e-9)) * (vec_scores.max() + 0.1)
        top_indices = np.argsort(-combined)[:top_k]

        results = []
        max_raw_vec = float(vec_scores.max())
        max_raw_bm25 = float(bm25_scores.max())
        for i in top_indices:
            c = self.chunks[int(i)]
            results.append({
                "chunk_id": c.chunk_id,
                "filename": c.filename,
                "source_type": c.source_type,
                "section": c.section,
                "text": c.text,
                "vector_score": round(float(vec_scores[int(i)]), 4),
                "bm25_score": round(float(bm25_scores[int(i)]), 4),
                "hybrid_score": round(float(combined[int(i)]), 4),
            })

        # Honest Knowledge Limitation flag when neither lexical nor semantic match is strong
        knowledge_gap = (max_raw_vec < 0.085 and max_raw_bm25 < 1.8)
        return {
            "results": results,
            "knowledge_gap": knowledge_gap,
            "max_vector_score": round(max_raw_vec, 4),
            "max_bm25_score": round(max_raw_bm25, 4),
            "total_indexed_chunks": len(self.chunks),
        }
