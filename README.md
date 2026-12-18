# RANAH — Environmental Intelligence & Development Planning Platform

> **Understand Systems. Shape Futures. Create Impact.**

RANAH adalah platform **Environmental Intelligence** berbasis **Local-first PyTorch Deep Learning + Hybrid RAG + Cloud LLM API + Visual Workspace** untuk membantu NGO, organisasi lingkungan, peneliti, dan komunitas memahami persoalan lingkungan secara sistemik, menganalisis data, mensimulasikan skenario, dan merancang program berkelanjutan.

## Arsitektur: One RANAH AI, Multiple Intelligence Engines
Pengguna biasa hanya berinteraksi dengan satu asisten (**RANAH AI**) dan satu **Knowledge Center** tanpa perlu memilih engine AI. Di belakang layar, **RANAH Intelligence Orchestrator** mengelola seluruh engine secara otomatis, sementara konfigurasi teknis tersedia eksklusif di halaman **Pengaturan Administrator**:

1. **Internal Intelligence Engine (2 Model PyTorch Lokal, Trained From Scratch)**:
   - `MultiTaskIntentDomainNet`: Klasifikasi multi-task Intent (8 kelas termasuk `ambiguous` dan `out_of_domain`) & Environmental Domain (9 kelas) — *Val Intent Acc ~86.5%, Domain Acc ~83.8%*.
   - `EnvironmentalRiskResNet`: Tabular Residual MLP multi-task yang dilatih pada 3.000 observasi dataset sintetis 50 desa untuk memprediksi `environmental_risk_score` (*Test R² 0.96, RMSE 2.33*), `sustainability_index` (*Test R² 0.93*), dan `risk_level` (*Test Acc 93.5%*).
   - Mendukung **Live Retraining** melalui **Pengaturan Administrator**.
2. **Unified Knowledge Center (Hybrid RAG)**:
   - Pengguna menambahkan dokumen organisasi, referensi penelitian, atau dataset (**PDF, TXT, MD, CSV, XLSX, JSON**) -> otomatis di-chunk & diindeks ke **BM25 + TF-IDF Vector + Reciprocal Rank Fusion** lengkap dengan sitasi sumber serta deteksi **Knowledge Limitation**.
3. **Cloud Engine Adapter & Fallback Otomatis**:
   - Mendukung **Google Gemini API**, **Groq API**, **OpenAI API**, dan **Ollama** dengan **Automatic / Rule-based Routing** serta **Fallback Engine** otomatis ke Internal Engine tanpa memutus konteks percakapan.
4. **7 Function Calling / Tools Nyata**:
   - `classify_environmental_intent`, `search_knowledge_base`, `build_systems_map` (NetworkX + React Flow DPSIR/Problem Tree), `analyze_dataset` (Pandas + Pearson + K-Means + Isolation Forest), `predict_environmental_risk` (PyTorch ResNet), `simulate_scenario_fcm` (Fuzzy Cognitive Map + Emerging Issue Radar), dan `design_program` (Theory of Change + KPI).

## Jejak Pengembangan dari Starter Code (Rubrik Penilaian UAS)
Sesuai ketentuan Rubrik UAS (*"Penilaian implementasi memperhatikan kemampuan mahasiswa mengembangkan kode awal"*), repository ini menyimpan jejak evolusi yang jelas dan dapat ditelusuri:
1. **`starter_baseline/project_app.py`** — Kode awal (*starter template* **Multazam** berbasis Streamlit + LangChain + Gemini) disimpan utuh sebagai pembanding *Before*.
2. **`project_app.py`** — Pengembangan langsung dari starter code yang mempertahankan pola `st.session_state["chat_history"]`, `SystemMessage`, `HumanMessage`, `AIMessage`, `st.chat_input()`, dan `st.chat_message()`, namun sudah dihubungkan ke **RANAH Intelligence Orchestrator** (Hybrid RAG + 2 Model PyTorch DL + 7 Tools + Upload Dokumen + Mode Demo *Before/After*).
3. **`ranah-backend/` + `ranah-frontend/`** — Evolusi penuh ke platform web produksi (*FastAPI + MySQL + React + React Flow + Apache ECharts + PWA + Notifikasi + Suara 2-Arah + Maskot Hidup Tunas + Project Workspace & PDF Export*).

## Cara Menjalankan Lokal

### 1. Backend (FastAPI + PyTorch)
```powershell
cd ranah-backend
.\.venv\Scripts\activate
# Opsional: salin .env.example ke .env dan isi GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```powershell
cd ranah-frontend
npm run dev
```
Buka `http://localhost:5173`.

### 3. Menjalankan Evaluasi 6 Kategori Rubrik UAS
```powershell
cd ranah-backend
.\.venv\Scripts\python.exe scripts/evaluate_uas_rubric.py
```

## Deployment Publik (Bonus +5 Poin UAS)
Repository ini sudah dilengkapi **`Dockerfile`** (multi-stage build: React + FastAPI + pre-trained PyTorch `.pt` models) dan **`render.yaml`**.
1. Push repository ini ke GitHub (pastikan file `.env` tidak ikut ter-commit; sudah dilindungi `.gitignore`).
2. Hubungkan repo ke **Render.com** (Blueprint / Docker Web Service), **Railway**, atau **Hugging Face Spaces (Docker)**.
3. (Opsional) Tambahkan `GEMINI_API_KEY` atau `GROQ_API_KEY` pada Environment Variables platform deployment.
4. Aplikasi frontend & API otomatis aktif dalam satu URL publik!
