"""
RANAH — Environmental Intelligence & Development Platform (Streamlit Traceable Edition)
Dikembangkan langsung dari starter code Multazam (starter_baseline/project_app.py).

Cara jalankan (versi Streamlit):
    streamlit run project_app.py

Cara jalankan (versi Full-Stack Web App + PWA + Maskot Tunas + MySQL):
    cd ranah-backend && .\\.venv\\Scripts\\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

import streamlit as st

# [IMPROVEMENT 1] Hubungkan ke modul RANAH Backend (PyTorch DL + Hybrid RAG + 7 Tools + MySQL)
BACKEND_DIR = Path(__file__).resolve().parent / "ranah-backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# [IMPROVEMENT 2] Muat .env secara aman (mendukung .env di root maupun ranah-backend/.env)
for env_candidate in (BACKEND_DIR / ".env", Path(".env")):
    if env_candidate.exists():
        for line in env_candidate.read_text(encoding="utf-8").splitlines():
            if line.strip() and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip())
        break

# [IMPROVEMENT 3] Pertahankan struktur pesan LangChain dari starter code (fallback ke dataclass ringan jika belum terinstal)
try:
    from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
except ImportError:
    from dataclasses import dataclass

    @dataclass
    class _BaseMsg:
        content: str

        @property
        def text(self) -> str:
            return self.content

    class SystemMessage(_BaseMsg):
        pass

    class HumanMessage(_BaseMsg):
        pass

    class AIMessage(_BaseMsg):
        pass

from app.services.runtime import runtime


@st.cache_resource(show_spinner="Memuat RANAH Intelligence Engine (PyTorch DL + Hybrid RAG)...")
def get_ranah_runtime():
    runtime.initialize()
    return runtime


rt = get_ranah_runtime()

# [IMPROVEMENT 4] Identitas & Layout Calm Intelligence Workspace (menggantikan header Multazam)
st.set_page_config(page_title="RANAH — Environmental Intelligence", page_icon="🌱", layout="wide")
st.title("🌱 RANAH AI")
st.markdown("**Environmental & Development Intelligence** — *Understand Systems. Shape Futures. Create Impact.*")

# [IMPROVEMENT 5] Sidebar Perpustakaan (Upload Dokumen untuk AI Belajar) & Mode Demo Before/After
with st.sidebar:
    st.subheader("Perpustakaan Pengetahuan")
    st.caption(f"Terhubung: **{len(rt.rag_engine.chunks)} bagian referensi** di Hybrid RAG (BM25 + Vector).")

    uploaded = st.file_uploader(
        "Tambah Dokumen / Referensi (PDF, TXT, MD, CSV)",
        type=["pdf", "txt", "md", "csv"],
    )
    if uploaded is not None:
        save_path = BACKEND_DIR / "storage" / "uploads" / uploaded.name
        save_path.parent.mkdir(parents=True, exist_ok=True)
        save_path.write_bytes(uploaded.getvalue())
        res = rt.rag_engine.ingest_file(save_path, doc_id=f"st-{uploaded.name}", source_type="uploaded")
        st.success(f"Berhasil dipelajari: {res['chunk_count']} chunk baru!")

    st.divider()
    demo_mode = st.selectbox(
        "Mode Demo Evaluasi (Admin)",
        options=["full_ranah", "llm_only", "local_only"],
        format_func=lambda x: {
            "full_ranah": "RANAH Full (LLM + Hybrid RAG + PyTorch DL + Tools)",
            "llm_only": "Baseline LLM Only (Perbandingan Before)",
            "local_only": "Local Only (Offline PyTorch DL + RAG)",
        }[x],
    )
    rt.orchestrator.demo_mode = demo_mode

# [IMPROVEMENT 6] SystemMessage diperbarui dari domain Haji (Multazam) ke domain Lingkungan & Pembangunan (RANAH)
if "chat_history" not in st.session_state:
    st.session_state["chat_history"] = [
        SystemMessage(
            content=(
                "Anda adalah RANAH AI (Environmental & Development Intelligence Assistant). "
                "Gunakan bahasa Indonesia yang hangat, jelas, berbasis bukti, sertakan sitasi sumber, "
                "akui keterbatasan data secara jujur, dan tolak pertanyaan di luar domain lingkungan."
            )
        )
    ]
if "chat_meta" not in st.session_state:
    st.session_state["chat_meta"] = []

# Menampilkan history chat (struktur asli starter code dipertahankan)
meta_idx = 0
for chat in st.session_state["chat_history"]:
    if isinstance(chat, SystemMessage):
        continue
    elif isinstance(chat, HumanMessage):
        role = "user"
    else:
        role = "assistant"
    with st.chat_message(name=role):
        st.markdown(chat.content)
        if role == "assistant" and meta_idx < len(st.session_state["chat_meta"]):
            meta = st.session_state["chat_meta"][meta_idx]
            meta_idx += 1
            if meta.get("citations"):
                with st.expander(f"Sumber Referensi ({len(meta['citations'])} dokumen)"):
                    for c in meta["citations"]:
                        st.markdown(f"- **{c['filename']}** ({c['section']}): {c['excerpt']}")
            if meta.get("tool_calls"):
                with st.expander(f"Tools Dieksekusi ({len(meta['tool_calls'])})"):
                    for tc in meta["tool_calls"]:
                        st.markdown(f"- `{tc['tool']}` ({tc['duration_ms']} ms) — {tc['summary']}")

# Minta prompt dari user (widget asli starter code)
user_prompt = st.chat_input(placeholder="Tanyakan isu lingkungan, peta DPSIR, analisis data, atau rancangan program...")
if not user_prompt:
    st.stop()

with st.chat_message(name="user"):
    st.markdown(user_prompt)

# Susun riwayat multi-turn untuk RANAH Orchestrator
history_dicts = [
    {"role": "user" if isinstance(m, HumanMessage) else "assistant", "content": m.content}
    for m in st.session_state["chat_history"]
    if not isinstance(m, SystemMessage)
]
st.session_state["chat_history"].append(HumanMessage(content=user_prompt))

# [IMPROVEMENT 7] Ganti pemanggilan tunggal client_gemini.invoke() -> RANAH Multi-Engine Orchestrator
# (PyTorch Intent & Risk DL + Hybrid RAG + 7 Tools + Gemini Cloud LLM + Guardrails)
with st.spinner("RANAH AI sedang mencari referensi dan menganalisis..."):
    result = asyncio.run(rt.orchestrator.handle_message(user_prompt, history_dicts))

ai_reply = result["reply"]
st.session_state["chat_history"].append(AIMessage(content=ai_reply))
st.session_state["chat_meta"].append(
    {"citations": result.get("citations", []), "tool_calls": result.get("tool_calls", [])}
)

with st.chat_message(name="assistant"):
    st.markdown(ai_reply)
    if result.get("citations"):
        with st.expander(f"Sumber Referensi ({len(result['citations'])} dokumen)"):
            for c in result["citations"]:
                st.markdown(f"- **{c['filename']}** ({c['section']}): {c['excerpt']}")
    if result.get("tool_calls"):
        with st.expander(f"Tools Dieksekusi ({len(result['tool_calls'])})"):
            for tc in result["tool_calls"]:
                st.markdown(f"- `{tc['tool']}` ({tc['duration_ms']} ms) — {tc['summary']}")
