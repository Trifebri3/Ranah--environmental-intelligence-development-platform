"""
Otak utama RANAH AI (Intelligence Orchestrator).
Di sini semua alur berpikir RANAH diatur di belakang layar supaya pengguna
cukup melihat satu asisten saja:
  - Cek dulu apakah cuma sapaan santai (biar bisa chatan biasa)
  - Deteksi intent & domain pakai model PyTorch lokal kita
  - Tolak halus kalau pertanyaannya di luar isu lingkungan (out-of-domain)
  - Cari referensi dulu di Perpustakaan (Hybrid RAG: BM25 + Vector)
  - Jalankan tools analisis (DPSIR, K-Means, anomali, simulasi FCM, ToC) kalau perlu
  - Rangkai jawaban paling pas lewat Gemini (atau fallback lokal kalau lagi offline)
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any

from app.ai.providers.llm_provider import HybridLLMProvider
from app.ai.rag.hybrid_rag import HybridRAGEngine
from app.algorithms.data_science import (
    analyze_correlations,
    detect_anomalies,
    profile_dataset,
    run_kmeans_clustering,
)
from app.algorithms.program_design import build_program_blueprint
from app.algorithms.scenario_fcm import run_fcm_simulation
from app.algorithms.systems_thinking import build_systems_map
from app.ml.intent_classifier import IntentDomainPredictor
from app.ml.risk_predictor import EnvironmentalRiskPredictor

SYSTEM_PROMPT = """Anda adalah RANAH AI (Environmental & Development Intelligence Assistant) untuk masyarakat, organisasi lingkungan, NGO, peneliti, lembaga pembangunan, dan komunitas.

Prinsip wajib Anda:
1. Satu Identitas Produk: Perkenalkan diri selalu sebagai RANAH AI. Jangan pernah menyebut nama model internal, API eksternal, PyTorch, Gemini, Groq, atau detail teknis engine kepada pengguna.
2. Berbasis Bukti & Cerdas Konteks: Utamakan fakta dan sitasi dari Knowledge Center serta hasil analisis RANAH bila tersedia. Untuk isu lingkungan, sosial-ekologi, dan pembangunan luas yang belum tercatat spesifik di Knowledge Center (misalnya tambang ilegal, pencemaran pabrik, limbah B3, kualitas udara, konflik lahan, advokasi & pelaporan lingkungan), tetap jawab secara empatik, relevan, konkret, dan komprehensif berdasarkan ilmu lingkungan dan regulasi yang berlaku di Indonesia — namun jangan mengarang angka statistik atau data lapangan palsu.
3. Jujur terhadap Keterbatasan: Jika pengguna meminta data real-time atau data lokal spesifik yang belum ada di Knowledge Center, jelaskan secara jujur dan sarankan pengguna mengunggah dokumen/data di Perpustakaan RANAH.
4. Fokus Domain Lingkungan Luas: Layani seluruh spektrum persoalan lingkungan, ekologi, iklim, energi, air, sampah, kehutanan, pesisir, pertanian, bencana, pertambangan/pencemaran, dan pembangunan masyarakat. Tolak dengan sopan HANYA pertanyaan yang jelas di luar domain tersebut (misalnya percintaan/pacaran, resep masakan, skor olahraga, kripto/saham, coding toko online, hiburan/gosip).
5. Gunakan Bahasa Indonesia yang hangat, manusiawi, jernih, terstruktur, dan langsung membantu (kecuali pengguna bertanya dalam Bahasa Inggris). Di akhir jawaban, boleh tawarkan 1 langkah lanjutan yang natural.
"""

REALTIME_OR_OUTSIDE_KB_PATTERNS = [
    r"\bhari ini\b",
    r"\bkemarin\b",
    r"\bsaat ini di kecamatan\b",
    r"\breal[- ]?time\b",
    r"\bcuaca besok\b",
    r"\b2027\b",
    r"\b2028\b",
    r"\bkabupaten\s+[a-z]+\s+bulan\s+lalu\b",
    r"\bdata sensus resmi terbaru\b",
    r"\bnama kepala desa\b",
    r"\banggaran apbd\b",
]

STRICT_OUT_OF_DOMAIN_PATTERNS = [
    r"\b(?:resep|masak|nasi goreng|brownies|seblak|rendang|kuliner)\b",
    r"\b(?:liga champions|sepak bola|nba|piala dunia|skor bola|timnas|badminton|moto ?gp)\b",
    r"\b(?:bitcoin|kripto|crypto|saham|bbca|trading|forex|ihsg|slot|judi)\b",
    r"\b(?:puisi cinta|pacar|pacaran|mantan|gebetan|curhat cinta|bucin|pdkt|jodoh|zodiak|ramalan bintang)\b",
    r"\b(?:cheat|gta|mobile legends|valorant|free fire|pubg|minecraft|pc gaming|rtx)\b",
    r"\b(?:film horor|netflix|drakor|k-?pop|artis|selebriti|gosip|lirik lagu)\b",
    r"\b(?:sakit gigi|obat batuk|resep dokter|diet cepat|skincare)\b",
    r"\b(?:scrape instagram|hack|coding|kode html|html dan css|javascript|buatkan game|toko baju|toko online|hitung hasil \d+)\b",
]


REGION_HINTS = [
    "aceh", "sumatera", "sumatra", "riau", "jambi", "bengkulu", "lampung", "bangka", "belitung",
    "banten", "jakarta", "jawa", "bandung", "bogor", "garut", "tasik", "cirebon", "baleendah",
    "semarang", "solo", "surakarta", "yogya", "jogja", "gunungkidul", "surabaya", "malang", "madura",
    "bali", "lombok", "ntb", "ntt", "kupang", "flores", "sumba",
    "kalimantan", "pontianak", "samarinda", "balikpapan", "banjarmasin", "palangkaraya", "kapuas", "dayak",
    "sulawesi", "makassar", "manado", "palu", "kendari", "gorontalo",
    "maluku", "ambon", "ternate", "papua", "jayapura", "sorong", "merauke",
    "pesisir", "pantai", "gunung", "pegunungan", "hulu", "hilir", "gambut", "karst", "perkotaan", "pedesaan", "pulau",
]


def _assess_context_sufficiency(
    user_message: str,
    history: list[dict[str, str]],
    explicit_issue_label: str | None,
    domain: str,
) -> dict[str, Any]:
    """Menilai apakah informasi dari percakapan sudah cukup mengerucut untuk masuk ke 02 Problem Intelligence."""
    user_turns = [m["content"] for m in history if m["role"] == "user"] + [user_message]
    combined = " ".join(user_turns)
    combined_lower = combined.lower()

    location = _extract_location(user_message, history)
    has_named_region = any(re.search(rf"\b{r}\b", combined_lower) for r in REGION_HINTS)
    has_location = (location != "Wilayah Sasaran") or has_named_region

    if location == "Wilayah Sasaran" and has_named_region:
        for r in REGION_HINTS:
            if re.search(rf"\b{r}\b", combined_lower):
                location = r.title()
                break

    has_issue = bool(explicit_issue_label) or (domain not in {"general_methodology", "none_out_of_domain"}) or len(combined.split()) >= 5
    total_words = len(combined.split())
    # Dianggap punya detail cukup jika sudah minimal 2 giliran tanya-jawab ATAU pengguna sudah menulis penjelasan cukup rinci (>= 18 kata)
    has_detail = (len(user_turns) >= 2 and total_words >= 12) or total_words >= 20

    known: list[str] = []
    missing: list[str] = []

    if has_issue:
        known.append(f"Topik: {explicit_issue_label or domain.replace('_', ' ')}")
    else:
        missing.append("Topik atau persoalan lingkungan utama yang dihadapi")

    if has_location:
        known.append(f"Wilayah: {location}")
    else:
        missing.append("Lokasi/daerah spesifik (mis. desa, kabupaten, provinsi — pendekatan Kalimantan, Jawa, & pesisir berbeda)")

    if has_detail:
        known.append("Detail kondisi & konteks lapangan sudah tersedia")
    else:
        missing.append("Detail kondisi lapangan (dampak ke warga, penyebab yang terlihat, atau tujuan yang ingin dicapai)")

    score = int(round(((1 if has_issue else 0) + (1 if has_location else 0) + (1 if has_detail else 0)) / 3 * 100))
    ready = bool(has_issue and has_location and has_detail)
    return {
        "ready_for_mapping": ready,
        "score": score,
        "location": location if has_location else None,
        "known": known,
        "missing": missing,
    }


def _extract_location(text: str, history: list[dict[str, str]]) -> str:
    combined = text + " " + " ".join(m["content"] for m in history[-4:] if m["role"] == "user")
    # Match "di <lokasi>" or "desa/kecamatan/kabupaten/wilayah <lokasi>" (case-insensitive!)
    m_pref = re.search(
        r"\b(?:desa|kelurahan|kecamatan|kabupaten|kota|wilayah|daerah|sungai|das)\s+([a-zA-Z][a-zA-Z\s]{1,26})",
        combined,
        flags=re.IGNORECASE,
    )
    if m_pref:
        loc = re.split(r"[,.?!]|\b(?:untuk|yang|dengan|karena|agar|supaya|secara|selama)\b", m_pref.group(0), flags=re.IGNORECASE)[0]
        return " ".join(w.capitalize() for w in loc.strip().split())

    m_di = re.search(r"\bdi\s+([a-zA-Z][a-zA-Z\s]{2,24})", text, flags=re.IGNORECASE)
    if m_di:
        raw = re.split(r"[,.?!]|\b(?:untuk|yang|dengan|karena|agar|supaya|secara|selama|tahun|bulan)\b", m_di.group(1), flags=re.IGNORECASE)[0].strip()
        if raw.lower() not in {"indonesia", "desa", "wilayah", "sana", "sini", "lapangan", "rumah", "sekitar"}:
            return " ".join(w.capitalize() for w in raw.split())

    if "pesisir" in combined.lower():
        return "Desa Pesisir"
    if "dataran tinggi" in combined.lower() or "hulu" in combined.lower():
        return "Desa Dataran Tinggi"
    if "kekeringan" in combined.lower():
        return "Desa Rawan Kekeringan"
    return "Wilayah Sasaran"


ISSUE_TOPIC_PATTERNS: list[tuple[str, str, str]] = [
    (r"\b(?:tambang|pertambangan|galian|merkuri|tailing|batu bara|nikel|pasir ilegal)\b", "dampak pertambangan dan keadilan lingkungan", "environmental_governance"),
    (r"\b(?:polusi|pencemaran|limbah|asap|pabrik|b3|kebisingan|kualitas udara|pm2\.5|debu)\b", "pencemaran dan kualitas lingkungan", "waste_circular"),
    (r"\b(?:banjir|luapan|genangan|drainase|tanggul)\b", "banjir dan tata air", "water_watershed"),
    (r"\b(?:kekeringan|krisis air|air bersih|mata air|das|sungai|sumur)\b", "konservasi DAS dan air bersih", "water_watershed"),
    (r"\b(?:sampah|plastik|tps|3r|sirkular|kompos|daur ulang|bank sampah)\b", "pengelolaan sampah dan ekonomi sirkular", "waste_circular"),
    (r"\b(?:surya|plts|listrik|energi|panel|mikrohidro|padam|biogas)\b", "energi terbarukan dan listrik desa", "renewable_energy"),
    (r"\b(?:hutan|deforestasi|mangrove|agroforestri|longsor|erosi|hayati|karhutla|kebakaran|gambut|penebangan liar|illegal logging)\b", "konservasi hutan, gambut, dan ekosistem", "forest_biodiversity"),
    (r"\b(?:iklim|abrasi|rob|cuaca ekstrem|pemanasan|emisi|karbon|esg|sdgs)\b", "adaptasi perubahan iklim", "climate_adaptation"),
    (r"\b(?:pertanian|panen|pangan|sawah|pupuk|irigasi|tanah)\b", "pertanian berkelanjutan dan ketahanan pangan", "sustainable_agriculture"),
    (r"\b(?:laut|pesisir|terumbu karang|nelayan|satwa|ekosistem|lingkungan|ekologi|konservasi|amdal|konflik lahan|agraria)\b", "ekosistem dan tata kelola lingkungan", "environmental_governance"),
]


CASUAL_GREETING_PATTERNS = [
    r"^(?:halo|hallo|hai|hey|hi|selamat\s+(?:pagi|siang|sore|malam)|assalamualaikum|permisi)\b",
    r"\b(?:apa kabar|gimana kabarnya|lagi apa|siapa kamu|kamu siapa|kenalan dong|terima kasih|makasih|thanks|oke sip|mantap|keren)\b",
]


def _is_casual_chat(text: str) -> bool:
    clean = text.strip().lower()
    if len(clean.split()) <= 8 and any(re.search(p, clean) for p in CASUAL_GREETING_PATTERNS):
        return True
    return False


def _detect_explicit_issue(text: str) -> tuple[str | None, str | None]:
    lower = text.lower()
    for pat, label, dom in ISSUE_TOPIC_PATTERNS:
        if re.search(pat, lower):
            return label, dom
    return None, None


def _extract_intervention_deltas(text: str) -> dict[str, float]:
    lower = text.lower()
    deltas: dict[str, float] = {}
    kw_match = re.search(r"(\d+)\s*kw", lower)
    if kw_match or "plts" in lower or "surya" in lower:
        deltas["renewable_capacity_kw"] = float(kw_match.group(1)) if kw_match else 35.0
        deltas["outage_hours"] = -8.0
    if "sampah" in lower or "bank sampah" in lower or "3r" in lower:
        deltas["waste_managed_pct"] = 30.0
        deltas["water_quality_idx"] = 10.0
    if "hutan" in lower or "agroforestri" in lower or "mangrove" in lower:
        deltas["forest_cover_pct"] = 12.0
        deltas["water_availability_idx"] = 10.0
    if not deltas:
        deltas = {
            "renewable_capacity_kw": 30.0,
            "waste_managed_pct": 25.0,
            "forest_cover_pct": 10.0,
        }
    return deltas


class RanahOrchestrator:
    def __init__(
        self,
        intent_model: IntentDomainPredictor,
        risk_model: EnvironmentalRiskPredictor,
        rag_engine: HybridRAGEngine,
        llm_provider: HybridLLMProvider,
        default_dataset_path: Path,
    ) -> None:
        self.intent_model = intent_model
        self.risk_model = risk_model
        self.rag_engine = rag_engine
        self.llm_provider = llm_provider
        self.default_dataset_path = default_dataset_path
        self.routing_strategy: str = "automatic"  # automatic | rule_based
        self.demo_mode: str = "full_ranah"  # full_ranah (LLM+RAG+Data+Tools) | llm_only (Baseline LLM) | local_only
        self.fallback_enabled: bool = True
        self.telemetry: dict[str, Any] = {
            "total_requests": 0,
            "internal_engine_requests": 0,
            "cloud_engine_requests": 0,
            "fallback_events": 0,
            "avg_latency_ms": 0.0,
            "total_citations_served": 0,
            "tool_usage_counts": {},
            "recent_routes": [],
        }

    def _record_telemetry(
        self,
        engine_used: str,
        intent: str,
        latency_ms: float,
        fell_back: bool,
        tool_calls: list[dict[str, Any]] | None = None,
        citations_count: int = 0,
    ) -> None:
        t = self.telemetry
        n = t["total_requests"]
        t["total_requests"] = n + 1
        if engine_used.startswith("local") or engine_used.startswith("internal"):
            t["internal_engine_requests"] += 1
        else:
            t["cloud_engine_requests"] += 1
        if fell_back:
            t["fallback_events"] += 1
        t["total_citations_served"] += citations_count
        for tc in (tool_calls or []):
            name = tc.get("tool", "unknown")
            t["tool_usage_counts"][name] = t["tool_usage_counts"].get(name, 0) + 1
        t["avg_latency_ms"] = round((t["avg_latency_ms"] * n + latency_ms) / (n + 1), 1)
        t["recent_routes"] = (
            [{
                "intent": intent,
                "engine": engine_used,
                "latency_ms": round(latency_ms, 1),
                "tools": len(tool_calls or []),
                "citations": citations_count,
                "fallback": fell_back,
            }]
            + t["recent_routes"]
        )[:15]

    async def handle_message(
        self,
        user_message: str,
        history: list[dict[str, str]],
        active_dataset_path: Path | None = None,
        persona: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        req_start = time.perf_counter()
        tool_calls: list[dict[str, Any]] = []
        user_steps: list[str] = []
        visual_payload: dict[str, Any] | None = None
        citations: list[dict[str, Any]] = []

        # Baseline Demo Mode: Plain LLM Only (for UAS Before-vs-After comparison!)
        if self.demo_mode == "llm_only":
            llm_msgs = list(history[-6:]) + [{"role": "user", "content": user_message}]
            reply_llm, prov = await self.llm_provider.generate(
                "Anda adalah asisten AI umum untuk isu lingkungan. Jawab singkat dan jelas dalam Bahasa Indonesia.",
                llm_msgs,
            )
            final = reply_llm or (
                "Mode **Baseline LLM Only** aktif, tetapi API key Cloud LLM belum terhubung di `ranah-backend/.env`. "
                "Isi `GEMINI_API_KEY` atau `GROQ_API_KEY` di `.env` untuk membandingkan LLM polos vs RANAH Full (LLM + RAG + Data + Visualisasi)."
            )
            self._record_telemetry(f"demo_llm_only:{prov}", "llm_only", (time.perf_counter() - req_start) * 1000, reply_llm is None)
            return {
                "reply": final,
                "provider": f"demo_llm_only:{prov}",
                "classification": {"intent": "llm_only", "intent_confidence": 1.0, "domain": "general", "domain_confidence": 1.0, "model": "Baseline LLM"},
                "tool_calls": [],
                "user_steps": ["Menjawab langsung dengan mode Baseline LLM (tanpa Knowledge Center & analisis data)"],
                "citations": [],
                "visual_payload": None,
                "suggested_followups": [],
            }

        # 0. Casual / Friendly Buddy Chat (so users can chat naturally anytime!)
        if _is_casual_chat(user_message) and not _detect_explicit_issue(user_message)[0]:
            lower_c = user_message.lower()
            if any(w in lower_c for w in ["terima kasih", "makasih", "thanks"]):
                reply = "Sama-sama! Senang bisa menemanimu hari ini. Kalau ada isu lingkungan, ide proyek, atau sekadar mau ngobrol soal kebiasaan ramah lingkungan, cerita saja kapan pun ya!"
            elif any(w in lower_c for w in ["siapa kamu", "kamu siapa", "kenalan"]):
                reply = (
                    "Hai! Aku **RANAH** — *Your Environmental Intelligence Buddy*. 🌱\n\n"
                    "Aku bisa jadi teman ngobrol santai soal gaya hidup ramah lingkungan, sekaligus rekan kerja untuk memetakan akar masalah (DPSIR/Problem Tree), menganalisis data wilayah, mensimulasikan skenario, dan merancang program nyata.\n\n"
                    "Ada cerita atau pertanyaan apa hari ini?"
                )
            else:
                reply = (
                    "Hai! 🌱 Senang ketemu kamu di **RANAH**.\n\n"
                    "Ada hal baik apa yang mau kita lakukan hari ini? Kamu bisa cerita santai tentang kondisi lingkungan di sekitarmu, bertanya apa saja soal isu lingkungan, atau mulai merancang proyek bersama."
                )
            self._record_telemetry("internal_buddy_chat", "casual_chat", (time.perf_counter() - req_start) * 1000, False)
            return {
                "reply": reply,
                "provider": "internal_buddy_chat",
                "classification": {"intent": "casual_chat", "intent_confidence": 0.99, "domain": "general_methodology", "domain_confidence": 0.99, "model": "RANAH Buddy"},
                "tool_calls": [],
                "user_steps": ["Menyapa pengguna secara ramah"],
                "citations": [],
                "visual_payload": None,
                "suggested_followups": [
                    "Apa itu pertanian regeneratif dan manfaatnya?",
                    "Saya mau memahami masalah banjir di wilayah saya",
                    "Ide tantangan 7 hari ramah lingkungan di rumah",
                ],
            }

        # 1. Internal Engine: Intent & Domain Understanding
        t0 = time.perf_counter()
        dl_cls = self.intent_model.predict(user_message)
        tool_calls.append({
            "tool": "classify_environmental_intent",
            "engine": "Internal Intelligence Engine",
            "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
            "summary": f"intent={dl_cls['intent']} ({dl_cls['intent_confidence']:.2f}), domain={dl_cls['domain']}",
        })

        intent = dl_cls["intent"]
        domain = dl_cls["domain"]

        # Multi-turn context carryover
        prior_user_msgs = [m["content"] for m in history if m["role"] == "user"]
        if prior_user_msgs and (intent == "ambiguous" or domain == "general_methodology"):
            last_ctx = prior_user_msgs[-1]
            ctx_cls = self.intent_model.predict(f"{last_ctx}. {user_message}")
            if ctx_cls["domain"] != "none_out_of_domain" and domain in {"general_methodology", "none_out_of_domain"}:
                domain = ctx_cls["domain"]
            if intent == "ambiguous" and len(user_message.split()) >= 4 and ctx_cls["intent"] not in {"ambiguous", "out_of_domain"}:
                intent = ctx_cls["intent"]

        # Detect explicit environmental topic so concrete stories like "masalah banjir di baleendah"
        # NEVER get misclassified as generic "ambiguous"!
        explicit_issue_label, explicit_domain = _detect_explicit_issue(user_message)

        # Strict Out-of-Domain check: if explicitly non-environmental and has NO environmental topic -> MUST REFUSE!
        lower = user_message.lower()
        if not explicit_issue_label and any(re.search(pat, lower) for pat in STRICT_OUT_OF_DOMAIN_PATTERNS):
            intent = "out_of_domain"
            domain = "none_out_of_domain"
            dl_cls["intent"] = "out_of_domain"
            dl_cls["domain"] = "none_out_of_domain"

        if explicit_domain and intent != "out_of_domain":
            domain = explicit_domain

        # Deterministic routing rules for clear task intents
        explicit_visual_request = any(
            k in lower
            for k in [
                "dpsir", "problem tree", "akar masalah", "sebab akibat", "causal loop", "peta sistem", "peta masalah",
                "k-means", "kmeans", "clustering", "klaster", "anomali", "isolation forest", "korelasi", "statistik", "profil dataset", "grafik",
                "simulasi", "skenario", "fcm", "prediksi risiko", "emerging issue", "radar risiko",
                "theory of change", "logframe", "rancang program", "desain program", "buatkan program", "kpi", "monitoring", "baseline",
            ]
        )
        if any(k in lower for k in ["dpsir", "problem tree", "akar masalah", "sebab akibat", "causal loop", "peta sistem", "peta masalah"]):
            if intent != "out_of_domain":
                intent = "diagnose_system"
        elif any(k in lower for k in ["k-means", "kmeans", "clustering", "klaster", "anomali", "isolation forest", "korelasi", "statistik", "profil dataset"]):
            if intent != "out_of_domain":
                intent = "analyze_data"
        elif any(k in lower for k in ["simulasi", "skenario", "fcm", "prediksi risiko", "emerging issue", "radar risiko"]):
            if intent != "out_of_domain":
                intent = "envision_scenario"
        elif any(k in lower for k in ["theory of change", "logframe", "rancang program", "desain program", "buatkan program"]):
            if intent != "out_of_domain":
                intent = "design_program"
        elif any(k in lower for k in ["kpi", "monitoring", "evaluasi dampak", "baseline"]):
            if intent != "out_of_domain":
                intent = "monitor_impact"
        elif explicit_issue_label and intent == "ambiguous":
            # User membawa persoalan lingkungan nyata (mis. tambang ilegal, banjir, polusi) -> jawab langsung lewat LLM + RAG!
            intent = "basic_info"
        elif intent == "ambiguous" and len(user_message.split()) >= 6:
            # Kalimat cukup panjang & bukan topik terlarang -> jangan lempar template klarifikasi kaku, biarkan LLM menilai & menjawab relevan!
            intent = "basic_info"
        elif (
            len(prior_user_msgs) == 0
            and not explicit_visual_request
            and intent in {"diagnose_system", "design_program"}
            and explicit_issue_label
        ):
            # On initial exploratory discussion without explicit visual request, keep it calm text-first (no premature diagram!)
            intent = "basic_info"

        # 2. Guardrail A: Strict Out-of-Domain Refusal
        if intent == "out_of_domain":
            user_steps.append("Menolak pertanyaan di luar konteks isu lingkungan & pembangunan")
            reply = (
                "Mohon maaf, saya **tidak dapat menjawab** pertanyaan tersebut karena berada "
                "**di luar domain dan konteks isu lingkungan serta pembangunan berkelanjutan**.\n\n"
                "Sebagai **RANAH AI**, saya hanya melayani diskusi dan analisis seputar:\n"
                "- **Isu Lingkungan & Iklim**: energi terbarukan desa, konservasi DAS & banjir, pengelolaan sampah, pertanian regeneratif, mangrove, dan biodiversitas.\n"
                "- **Pemetaan Sistem**: analisis akar masalah (*Problem Tree*) dan *DPSIR*.\n"
                "- **Analisis Data & Skenario**: statistik wilayah, anomali, proyeksi risiko, dan *Emerging Issue Radar*.\n"
                "- **Perencanaan Program**: *Theory of Change*, *Logframe*, dan KPI dampak.\n\n"
                "Silakan ajukan pertanyaan yang berkaitan dengan lingkungan atau pembangunan wilayah ya!"
            )
            self._record_telemetry("internal_guardrail", intent, (time.perf_counter() - req_start) * 1000, False)
            return {
                "reply": reply,
                "provider": "internal_guardrail",
                "classification": dl_cls,
                "tool_calls": tool_calls,
                "user_steps": user_steps,
                "citations": [],
                "visual_payload": None,
                "suggested_followups": [
                    "Jelaskan potensi energi surya komunal untuk desa terpencil",
                    "Buatkan analisis DPSIR untuk masalah kekeringan desa",
                    "Analisis data wilayah untuk mendeteksi desa berisiko tinggi",
                ],
            }

        # 3. Guardrail B: Ambiguous Question
        # HANYA pakai template klarifikasi lokal kalau Cloud LLM tidak aktif & input benar-benar samar (< 5 kata tanpa topik).
        # Jika Cloud LLM (Gemini/Groq) aktif, biarkan LLM menjawab secara natural & cerdas!
        if intent == "ambiguous" and (self.demo_mode == "local_only" or not self.llm_provider.has_external_llm()):
            user_steps.append("Mengidentifikasi kebutuhan klarifikasi konteks")
            reply = (
                "Saya siap membantu! Agar analisis RANAH AI lebih tepat sasaran, boleh saya minta sedikit klarifikasi berikut:\n\n"
                "1. **Isu lingkungan atau pembangunan apa** yang sedang dihadapi? (misalnya: *Energi Surya Desa*, *Konservasi DAS & Air Bersih*, *Pengelolaan Sampah & Ekonomi Sirkular*, atau *Adaptasi Iklim Pesisir*)\n"
                "2. **Karakteristik wilayahnya** seperti apa? (desa pertanian, pesisir, dataran tinggi, atau rawan kekeringan)\n"
                "3. **Keluaran apa yang Anda butuhkan sekarang?** (penjelasan referensi, peta akar masalah, analisis data, simulasi skenario, atau rancangan program)\n\n"
                "Anda juga dapat menambahkan dokumen atau laporan proyek melalui **Knowledge Center** agar analisis saya menyesuaikan konteks organisasi Anda."
            )
            self._record_telemetry("internal_clarifier", intent, (time.perf_counter() - req_start) * 1000, False)
            return {
                "reply": reply,
                "provider": "internal_clarifier",
                "classification": dl_cls,
                "tool_calls": tool_calls,
                "user_steps": user_steps,
                "citations": [],
                "visual_payload": None,
                "suggested_followups": [
                    "Saya ingin merancang program energi surya di desa pesisir",
                    "Buatkan Problem Tree untuk pencemaran sampah di sungai desa",
                    "Simulasikan skenario penurunan risiko lingkungan 5 tahun ke depan",
                ],
            }
        if intent == "ambiguous":
            # Cloud LLM aktif -> alihkan ke basic_info agar LLM langsung menjawab cerdas & relevan!
            intent = "basic_info"

        # 3b. Guided HCD Intake (User shared a concrete problem like "masalah banjir di Baleendah")
        if intent == "guided_intake":
            loc = _extract_location(user_message, history)
            issue_txt = explicit_issue_label or "persoalan lingkungan"
            user_steps.append(f"Memahami konteks awal {issue_txt} di {loc}")
            rag_out = self.rag_engine.search(user_message, top_k=3)
            citations = [
                {
                    "filename": r["filename"],
                    "section": r["section"],
                    "source_type": r["source_type"],
                    "score": r["hybrid_score"],
                    "excerpt": r["text"][:200] + ("..." if len(r["text"]) > 200 else ""),
                }
                for r in rag_out["results"]
                if r["hybrid_score"] > 0.06
            ]

            reply = (
                f"Baik, mari kita pahami persoalan **{issue_txt} di {loc}** secara bertahap.\n\n"
                "Dari cerita Anda, ada tiga hal utama yang sebaiknya kita lihat bersama terlebih dahulu:\n"
                f"1. **Kondisi lingkungan & pemicu utama** — apa faktor terbesar yang memicu {issue_txt} di {loc} (misalnya degradasi hulu/tutupan lahan, sistem drainase, sampah, atau cuaca ekstrem).\n"
                "2. **Dampaknya terhadap masyarakat** — siapa kelompok warga yang paling terdampak dan bagaimana pengaruhnya ke kehidupan sehari-hari.\n"
                "3. **Kesiapan data & aktor lokal** — pihak mana saja (warga, pemerintah desa/daerah, komunitas) yang bisa dilibatkan.\n\n"
                "Saya menyarankan kita mulai dengan menggali kondisi lapangannya sedikit atau langsung memetakan akar masalahnya sebelum merancang program.\n\n"
                f"**Apakah Anda sudah memiliki data atau dokumen terkait kondisi di {loc}, atau baru berupa observasi lapangan?**"
            )
            self._record_telemetry("internal_guided_intake", intent, (time.perf_counter() - req_start) * 1000, False)
            return {
                "reply": reply,
                "provider": "internal_guided_intake",
                "classification": dl_cls,
                "tool_calls": tool_calls,
                "user_steps": user_steps,
                "citations": citations,
                "visual_payload": None,
                "suggested_followups": [
                    f"Buatkan peta akar masalah (Problem Tree) untuk {issue_txt} di {loc}",
                    f"Rancang program dan Theory of Change untuk mengatasi {issue_txt} di {loc}",
                    f"Simulasikan skenario penurunan risiko untuk {loc}",
                ],
            }

        # 4. Unified Knowledge Center Retrieval
        t0 = time.perf_counter()
        rag_out = self.rag_engine.search(user_message, top_k=4)
        user_steps.append("Mencari referensi relevan di Knowledge Center")
        tool_calls.append({
            "tool": "search_knowledge_base",
            "engine": "Unified Knowledge Center (Hybrid RAG)",
            "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
            "summary": f"retrieved={len(rag_out['results'])} referensi, knowledge_gap={rag_out['knowledge_gap']}",
        })
        citations = [
            {
                "filename": r["filename"],
                "section": r["section"],
                "source_type": r["source_type"],
                "score": r["hybrid_score"],
                "excerpt": r["text"][:220] + ("..." if len(r["text"]) > 220 else ""),
            }
            for r in rag_out["results"]
            if r["hybrid_score"] > 0.05
        ]

        # 5. Guardrail C: Knowledge Limitation vs Smart LLM Fallback
        asks_realtime_or_outside = any(re.search(pat, lower) for pat in REALTIME_OR_OUTSIDE_KB_PATTERNS)
        if asks_realtime_or_outside:
            user_steps.append("Memverifikasi ketersediaan data real-time di Knowledge Center")
            reply = (
                "**Mohon Maaf — Keterbatasan Pengetahuan (Knowledge Limitation)**\n\n"
                "Mohon maaf, saat ini saya belum dapat menjawab pertanyaan tersebut secara akurat karena saya tidak memiliki "
                "data lapangan aktual, informasi real-time, atau dokumen spesifik terkait di dalam **Perpustakaan** RANAH.\n\n"
                "Sesuai prinsip analisis berbasis bukti, RANAH tidak akan mengarang angka atau fakta wilayah yang belum terverifikasi.\n\n"
                "**Langkah yang dapat Anda lakukan:**\n"
                "1. Tambahkan dokumen laporan, kajian PDF, atau dataset CSV terkait wilayah tersebut melalui menu **Perpustakaan** agar saya dapat langsung mempelajarinya dan menyertakan sitasi.\n"
                "2. Atau gunakan data simulasi wilayah yang tersedia untuk mengeksplorasi pola kerentanan dan skenario intervensi."
            )
            self._record_telemetry("internal_honesty_guard", intent, (time.perf_counter() - req_start) * 1000, False)
            return {
                "reply": reply,
                "provider": "internal_honesty_guard",
                "classification": dl_cls,
                "tool_calls": tool_calls,
                "user_steps": user_steps,
                "citations": citations[:2],
                "visual_payload": None,
                "suggested_followups": [
                    "Jelaskan kerangka DPSIR dan metodologi analisis RANAH",
                    "Analisis pola risiko pada data wilayah yang tersedia",
                ],
            }

        # If general knowledge_gap in local docs: use Cloud LLM if available; otherwise admit limitation cleanly (never dump irrelevant chunks!)
        if intent == "basic_info" and rag_out["knowledge_gap"]:
            if self.demo_mode != "local_only" and self.llm_provider.has_external_llm():
                user_steps.append("Menjawab dengan pengetahuan lingkungan umum karena dokumen lokal spesifik belum tersedia")
                llm_msgs = list(history[-6:]) + [{"role": "user", "content": user_message}]
                llm_ans, prov_used = await self.llm_provider.generate(SYSTEM_PROMPT, llm_msgs)
                if llm_ans:
                    self._record_telemetry(prov_used, intent, (time.perf_counter() - req_start) * 1000, False)
                    return {
                        "reply": llm_ans + "\n\n---\n*Catatan: Jawaban disusun dari pengetahuan lingkungan umum karena dokumen spesifik belum ada di Perpustakaan. Anda dapat mengunggah PDF/referensi terkait di menu **Perpustakaan**.*",
                        "provider": prov_used,
                        "classification": dl_cls,
                        "tool_calls": tool_calls,
                        "user_steps": user_steps,
                        "citations": [],
                        "visual_payload": None,
                        "suggested_followups": self._suggest_followups(intent, domain),
                    }
            reply = (
                "**Keterbatasan Pengetahuan (Knowledge Limitation)**\n\n"
                "Topik spesifik tersebut belum tersedia di dokumen **Perpustakaan** RANAH saat ini, dan belum ada API Cloud LLM yang terhubung.\n\n"
                "**Cara melengkapinya:**\n"
                "1. Unggah dokumen/referensi terkait di menu **Perpustakaan** agar RANAH langsung mempelajarinya.\n"
                "2. Atau isi `GEMINI_API_KEY` / `GROQ_API_KEY` di `ranah-backend/.env` agar RANAH dapat menjawab topik lingkungan umum secara lebih luas."
            )
            self._record_telemetry("internal_honesty_guard", intent, (time.perf_counter() - req_start) * 1000, False)
            return {
                "reply": reply,
                "provider": "internal_honesty_guard",
                "classification": dl_cls,
                "tool_calls": tool_calls,
                "user_steps": user_steps,
                "citations": [],
                "visual_payload": None,
                "suggested_followups": [
                    "Apa itu pertanian regeneratif dan manfaatnya bagi lingkungan?",
                    "Jelaskan potensi energi surya komunal di desa pedesaan",
                ],
            }

        # 6. Execute Domain Intelligence Tools
        tool_evidence: dict[str, Any] = {}
        dataset_path = active_dataset_path or self.default_dataset_path
        location = _extract_location(user_message, history)

        if intent == "diagnose_system":
            t0 = time.perf_counter()
            map_type = "PROBLEM_TREE" if "problem tree" in lower or "akar masalah" in lower else "DPSIR"
            dynamic_spec: dict[str, str] | None = None
            if self.demo_mode != "local_only" and self.llm_provider.has_external_llm():
                convo_excerpt = "\n".join(
                    f"{m['role']}: {m['content'][:320]}" for m in (history[-6:] + [{"role": "user", "content": user_message}])
                )
                map_prompt = (
                    "Berdasarkan percakapan di bawah ini, buat pemetaan sistem yang 100% SPESIFIK pada topik dan lokasi yang sedang dibahas pengguna.\n"
                    "Balas HANYA JSON valid (tanpa markdown/penjelasan lain) dengan 7 key berikut (masing-masing singkat 5-12 kata, Bahasa Indonesia):\n"
                    '{"title":"...","driver":"...","pressure":"...","state":"...","impact":"...","response_1":"...","response_2":"..."}\n\n'
                    f"Percakapan:\n{convo_excerpt}"
                )
                raw_map, _ = await self.llm_provider.generate(
                    "Anda adalah analis systems thinking lingkungan. Keluarkan HANYA objek JSON murni yang valid.",
                    [{"role": "user", "content": map_prompt}],
                    temperature=0.2,
                )
                if raw_map:
                    try:
                        m_json = re.search(r"\{[\s\S]*\}", raw_map)
                        if m_json:
                            parsed = json.loads(m_json.group(0))
                            if isinstance(parsed, dict):
                                dynamic_spec = {k: str(v).strip() for k, v in parsed.items() if v}
                    except Exception:
                        dynamic_spec = None
            smap = build_systems_map(domain=domain, map_type=map_type, dynamic_spec=dynamic_spec)
            user_steps.append(f"Menyusun peta sistem {map_type} sesuai topik diskusi dan menghitung titik ungkit utama")
            tool_calls.append({
                "tool": "build_systems_map",
                "engine": "Systems Analysis Engine",
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
                "summary": f"{map_type} ({smap['graph_metrics']['node_count']} node, {smap['graph_metrics']['edge_count']} relasi)",
            })
            tool_evidence["systems_map"] = smap
            visual_payload = {"type": "systems_map", "data": smap}

        elif intent == "analyze_data":
            t0 = time.perf_counter()
            prof = profile_dataset(dataset_path)
            corr = analyze_correlations(dataset_path, top_n=6)
            clusters = run_kmeans_clustering(dataset_path, n_clusters=4)
            anoms = detect_anomalies(dataset_path)
            user_steps.append("Menjalankan profiling data, korelasi, segmentasi wilayah, dan deteksi anomali")
            tool_calls.append({
                "tool": "analyze_dataset",
                "engine": "Data Science Engine",
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
                "summary": f"rows={prof['rows']}, clusters={clusters['n_clusters']}, anomalies={anoms['anomalies_detected']}",
            })
            tool_evidence["data_analysis"] = {
                "profile": {k: prof[k] for k in ["filename", "rows", "columns", "provenance", "missing_values", "top_risk_villages"]},
                "correlations": corr["top_correlations"][:5],
                "clusters": clusters["clusters"],
                "anomalies_detected": anoms["anomalies_detected"],
                "top_anomalies": anoms["top_anomalies"][:4],
            }
            chart = clusters["chart"] if any(k in lower for k in ["cluster", "klaster", "k-means"]) else (prof["profile_chart"] or clusters["chart"])
            visual_payload = {
                "type": "data_analysis",
                "data": {
                    "chart": chart,
                    "profile": prof,
                    "correlations": corr["top_correlations"],
                    "clusters": clusters["clusters"],
                    "anomalies": anoms,
                },
            }

        elif intent == "envision_scenario":
            t0 = time.perf_counter()
            deltas = _extract_intervention_deltas(user_message)
            profile_type = (
                "Coastal Village" if "pesisir" in lower
                else "Water-Stressed Village" if "kekeringan" in lower or "air" in lower
                else "Highland Village" if "hulu" in lower or "dataran tinggi" in lower
                else "Agricultural Village" if "pertanian" in lower
                else "Mixed Rural Settlement"
            )
            dl_sim = self.risk_model.simulate_intervention(
                baseline={"profile_type": profile_type}, deltas=deltas
            )
            fcm = run_fcm_simulation(domain=domain, horizon_years=5, intervention_strength=0.72)

            # Kontekstualisasi 100% judul grafik, ringkasan keputusan, langkah aksi, dan Emerging Issue Radar berdasarkan riwayat chat!
            if self.demo_mode != "local_only" and self.llm_provider.has_external_llm():
                convo_excerpt = "\n".join(
                    f"{m['role']}: {m['content'][:320]}" for m in (history[-6:] + [{"role": "user", "content": user_message}])
                )
                b_risk = dl_sim["baseline"]["environmental_risk_score"]
                a_risk = dl_sim["after_intervention"]["environmental_risk_score"]
                s_gain = dl_sim["sustainability_gain"]
                fut_prompt = (
                    "Berdasarkan percakapan berikut dan hasil simulasi risiko (Baseline="
                    f"{b_risk}, Pasca Intervensi={a_risk}, Peningkatan Keberlanjutan=+{s_gain}), "
                    "buat analisis Future Intelligence yang 100% SPESIFIK pada topik yang dibahas pengguna.\n"
                    "Balas HANYA JSON valid (tanpa markdown) dengan struktur:\n"
                    '{"chart_title":"Proyeksi Risiko 5 Tahun: <topik spesifik>",'
                    '"executive_summary":"2-3 kalimat kuat yang menjelaskan makna angka simulasi di atas terhadap topik pengguna serta urgensi pengambilan tindakan berbasis data.",'
                    '"action_guidance":["Langkah aksi konkret 1","Langkah aksi konkret 2","Langkah aksi konkret 3"],'
                    '"uncertainty_note":"1 kalimat catatan asumsi/ketidakpastian simulasi khusus topik ini.",'
                    '"emerging_issue_radar":['
                    '{"emerging_issue":"...","causal_pathway":"...","time_horizon":"1-3 tahun","confidence":0.82,"suggested_monitoring_indicator":"..."},'
                    '{"emerging_issue":"...","causal_pathway":"...","time_horizon":"2-5 tahun","confidence":0.78,"suggested_monitoring_indicator":"..."},'
                    '{"emerging_issue":"...","causal_pathway":"...","time_horizon":"3-5 tahun","confidence":0.74,"suggested_monitoring_indicator":"..."}'
                    "]}\n\n"
                    f"Percakapan:\n{convo_excerpt}"
                )
                raw_fut, _ = await self.llm_provider.generate(
                    "Anda adalah analis skenario lingkungan & mitigasi risiko. Keluarkan HANYA objek JSON murni yang valid dalam Bahasa Indonesia.",
                    [{"role": "user", "content": fut_prompt}],
                    temperature=0.2,
                )
                if raw_fut:
                    try:
                        m_json = re.search(r"\{[\s\S]*\}", raw_fut)
                        if m_json:
                            parsed = json.loads(m_json.group(0))
                            if isinstance(parsed, dict):
                                if parsed.get("chart_title") and isinstance(fcm.get("chart"), dict):
                                    fcm["chart"]["title"] = str(parsed["chart_title"])
                                if parsed.get("executive_summary"):
                                    fcm["executive_summary"] = str(parsed["executive_summary"])
                                if isinstance(parsed.get("action_guidance"), list) and parsed["action_guidance"]:
                                    fcm["action_guidance"] = [str(x) for x in parsed["action_guidance"][:4]]
                                if parsed.get("uncertainty_note"):
                                    fcm["uncertainty_note"] = str(parsed["uncertainty_note"])
                                if isinstance(parsed.get("emerging_issue_radar"), list) and parsed["emerging_issue_radar"]:
                                    fcm["emerging_issue_radar"] = parsed["emerging_issue_radar"][:4]
                    except Exception:
                        pass

            user_steps.append("Memproyeksikan perubahan risiko intervensi, skenario 5 tahun, dan Emerging Issue Radar sesuai topik diskusi")
            tool_calls.append({
                "tool": "predict_environmental_risk",
                "engine": "Internal Risk Predictor",
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
                "summary": f"risk {dl_sim['baseline']['environmental_risk_score']} -> {dl_sim['after_intervention']['environmental_risk_score']} (-{dl_sim['risk_reduction']})",
            })
            tool_calls.append({
                "tool": "simulate_scenario_fcm",
                "engine": "Scenario & Radar Engine",
                "duration_ms": 2.4,
                "summary": f"5-yr BAU={fcm['final_year_comparison']['bau_risk']} vs Interv={fcm['final_year_comparison']['intervention_risk']}",
            })
            tool_evidence["dl_prediction"] = dl_sim
            tool_evidence["fcm_simulation"] = fcm
            visual_payload = {
                "type": "scenario",
                "data": {"dl_prediction": dl_sim, "fcm": fcm},
            }

        elif intent in {"design_program", "monitor_impact"}:
            t0 = time.perf_counter()
            prog = build_program_blueprint(domain=domain, location=location)

            # Kontekstualisasi 100% Theory of Change & KPI program berdasarkan topik riwayat chat!
            if self.demo_mode != "local_only" and self.llm_provider.has_external_llm():
                convo_excerpt = "\n".join(
                    f"{m['role']}: {m['content'][:320]}" for m in (history[-6:] + [{"role": "user", "content": user_message}])
                )
                prog_prompt = (
                    "Berdasarkan percakapan berikut, susun rancangan program (Theory of Change & KPI) yang 100% SPESIFIK terhadap topik dan lokasi pengguna.\n"
                    "Balas HANYA JSON valid (tanpa markdown) dengan struktur:\n"
                    '{"title":"Program ...","goal":"Tujuan utama program ...",'
                    '"theory_of_change":{"inputs":["...","..."],"activities":["...","..."],"outputs":["...","..."],"outcomes":["...","..."],"impact":["...","..."]},'
                    '"exit_strategy":"Strategi keberlanjutan jangka panjang ...",'
                    '"kpis":['
                    '{"level":"Output","indicator":"...","baseline":"...","target":"...","verification":"..."},'
                    '{"level":"Outcome","indicator":"...","baseline":"...","target":"...","verification":"..."},'
                    '{"level":"Impact","indicator":"...","baseline":"...","target":"...","verification":"..."}'
                    "]}\n\n"
                    f"Percakapan:\n{convo_excerpt}"
                )
                raw_prog, _ = await self.llm_provider.generate(
                    "Anda adalah perancang program lingkungan & Theory of Change. Keluarkan HANYA objek JSON murni yang valid dalam Bahasa Indonesia.",
                    [{"role": "user", "content": prog_prompt}],
                    temperature=0.2,
                )
                if raw_prog:
                    try:
                        m_json = re.search(r"\{[\s\S]*\}", raw_prog)
                        if m_json:
                            parsed = json.loads(m_json.group(0))
                            if isinstance(parsed, dict) and parsed.get("title"):
                                prog["title"] = str(parsed["title"])
                                if parsed.get("goal"):
                                    prog["goal"] = str(parsed["goal"])
                                if isinstance(parsed.get("theory_of_change"), dict):
                                    prog["theory_of_change"] = parsed["theory_of_change"]
                                if parsed.get("exit_strategy"):
                                    prog["exit_strategy"] = str(parsed["exit_strategy"])
                                if isinstance(parsed.get("kpis"), list) and parsed["kpis"]:
                                    prog["kpis"] = parsed["kpis"]
                    except Exception:
                        pass

            user_steps.append(f"Menyusun Theory of Change dan indikator KPI kontekstual untuk {location}")
            tool_calls.append({
                "tool": "design_program",
                "engine": "Program Planning Engine",
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
                "summary": f"ToC + {len(prog['kpis'])} KPIs for {location}",
            })
            tool_evidence["program"] = prog
            visual_payload = {"type": "program", "data": prog}

        # 7. Intelligent Engine Synthesis (Automatic / Rule-based Routing with Seamless Fallback)
        context_sufficiency = _assess_context_sufficiency(
            user_message=user_message,
            history=history,
            explicit_issue_label=explicit_issue_label,
            domain=domain,
        )

        rag_context = "\n\n".join(
            f"[Sumber: {c['filename']} | Bagian: {c['section']}]\n{r['text']}"
            for c, r in zip(citations, rag_out["results"])
        )
        llm_messages = list(history[-6:])
        persona_note = ""
        if persona:
            tone = persona.get("tone", "seimbang")
            detail = persona.get("detail_level", "seimbang")
            role = persona.get("role", "teman belajar")
            custom = str(persona.get("custom_instruction", "")).strip()
            persona_note = (
                f"\nPreferensi Gaya Pengguna: gaya={tone}, kedalaman={detail}, peran={role}."
                + (f" Instruksi pribadi: {custom}" if custom else "")
            )

        discovery_guidance = ""
        if intent == "basic_info":
            if not context_sufficiency["ready_for_mapping"]:
                missing_str = "; ".join(context_sufficiency["missing"])
                discovery_guidance = (
                    "\n\n[ATURAN WAJIB DISCOVERY]: Informasi dari pengguna MASIH UMUM / BELUM LENGKAP "
                    f"(yang masih kurang: {missing_str}).\n"
                    "1. Berikan penjelasan/gambaran awal yang ringkas, empatik, dan relevan (jangan langsung memberi rekomendasi teknis final yang terlalu generik karena pendekatan tiap daerah seperti pedesaan Kalimantan, Jawa, karst, atau pesisir sangat berbeda).\n"
                    "2. WAJIB akhiri jawaban dengan bagian **'Agar analisis & petanya tepat sasaran, boleh cerita sedikit?'** berisi 2–3 pertanyaan klarifikasi spesifik dan ramah (terutama menanyakan lokasi/daerah, kondisi lapangan yang terlihat, siapa yang terdampak, dan tujuan pengguna)."
                )
            else:
                loc_str = context_sufficiency.get("location") or "wilayah yang Anda sebutkan"
                discovery_guidance = (
                    f"\n\n[KONTEKS SUDAH MENGERUCUT — {loc_str}]: Informasi lokasi dan konteks sudah cukup lengkap. "
                    f"Berikan analisis yang tajam dan spesifik sesuai karakteristik {loc_str}, lalu beri tahu pengguna secara ramah bahwa mereka sekarang sudah bisa membuka tab **02 Problem Intelligence** untuk memetakan akar masalah secara visual."
                )

        augmented_prompt = (
            f"Pertanyaan / Cerita Pengguna: {user_message}\n\n"
            f"Konteks Knowledge Center (gunakan jika relevan dengan topik pengguna):\n{rag_context or 'Belum ada dokumen spesifik di Knowledge Center untuk topik ini — gunakan pengetahuan ilmu lingkungan, regulasi, dan praktik terbaik yang relevan.'}\n\n"
            f"Hasil Analisis RANAH:\n{json.dumps(tool_evidence, ensure_ascii=False)[:3500]}"
            f"{persona_note}{discovery_guidance}\n\n"
            "Jawab langsung secara empatik, relevan, jelas, dan konkret terhadap inti permasalahan pengguna. "
            "Jika pertanyaan jelas di luar isu lingkungan & pembangunan (seperti percintaan/pacaran, hiburan, masakan, olahraga, kripto, coding umum), tolak dengan sopan. "
            "Sertakan sitasi sumber bila menggunakan konteks Knowledge Center, tanpa menyebut detail teknis engine AI."
        )
        llm_messages.append({"role": "user", "content": augmented_prompt})

        use_cloud = self.demo_mode != "local_only"
        if self.routing_strategy == "rule_based" and intent in {"analyze_data", "envision_scenario"}:
            use_cloud = False

        llm_reply = None
        provider_used = "internal_engine"
        fell_back = False
        if use_cloud:
            llm_reply, provider_used = await self.llm_provider.generate(SYSTEM_PROMPT, llm_messages)
            if "fallback" in provider_used:
                fell_back = True

        if llm_reply:
            final_reply = llm_reply
        else:
            final_reply = self._local_synthesize(
                intent=intent,
                rag_results=rag_out["results"],
                tool_evidence=tool_evidence,
            )

        self._record_telemetry(
            provider_used,
            intent,
            (time.perf_counter() - req_start) * 1000,
            fell_back,
            tool_calls=tool_calls,
            citations_count=len(citations),
        )

        return {
            "reply": final_reply,
            "provider": provider_used,
            "classification": dl_cls,
            "tool_calls": tool_calls,
            "user_steps": user_steps,
            "citations": citations,
            "visual_payload": visual_payload,
            "context_sufficiency": context_sufficiency,
            "suggested_followups": self._suggest_followups(intent, domain),
        }

    def _local_synthesize(
        self,
        intent: str,
        rag_results: list[dict[str, Any]],
        tool_evidence: dict[str, Any],
    ) -> str:
        parts: list[str] = []

        if intent == "diagnose_system" and "systems_map" in tool_evidence:
            sm = tool_evidence["systems_map"]
            lev = sm["graph_metrics"]["top_leverage_points"]
            parts.append(f"### Peta Analisis Sistemik ({sm['map_type']}) — {sm['title']}")
            parts.append(
                f"Saya telah menyusun peta hubungan sistem yang terdiri dari **{sm['graph_metrics']['node_count']} faktor utama** "
                f"dan **{sm['graph_metrics']['edge_count']} relasi kausal** di ruang kerja visual sebelah kanan."
            )
            parts.append("**Titik Ungkit Prioritas (Leverage Points):**")
            for item in lev:
                parts.append(
                    f"- **{item['label']}** ({item['category']}) — tingkat keterhubungan `{item['degree_centrality']}`"
                )

        elif intent == "analyze_data" and "data_analysis" in tool_evidence:
            da = tool_evidence["data_analysis"]
            p = da["profile"]
            parts.append(f"### Ringkasan Analisis Data Wilayah (`{p['filename']}`)")
            parts.append(
                f"- **Cakupan Data**: `{p['rows']}` observasi × `{p['columns']}` variabel (Status data: **`{p['provenance']}`**).\n"
                f"- **Deteksi Anomali**: Ditemukan **`{da['anomalies_detected']}` observasi ekstrem** "
                "(lonjakan curah hujan atau gangguan listrik yang perlu perhatian khusus)."
            )
            parts.append("**Korelasi Terkuat Antar Indikator:**")
            for c in da["correlations"][:4]:
                parts.append(f"- `{c['var_a']}` ↔ `{c['var_b']}`: **r = {c['pearson_r']}** (hubungan {c['direction']})")
            parts.append("**Segmentasi Kerentanan Wilayah:**")
            for cl in da["clusters"]:
                parts.append(f"- **{cl['label']}**: {cl['count']} wilayah")

        elif intent == "envision_scenario" and "dl_prediction" in tool_evidence:
            dl = tool_evidence["dl_prediction"]
            fcm = tool_evidence["fcm_simulation"]
            cmp = fcm["final_year_comparison"]
            parts.append("### Proyeksi Risiko & Simulasi Skenario Masa Depan")
            parts.append(
                f"**1. Estimasi Dampak Intervensi (berbasis data simulasi):**\n"
                f"- Kondisi Baseline: Skor Risiko **{dl['baseline']['environmental_risk_score']}** ({dl['baseline']['risk_level']}) | "
                f"Indeks Keberlanjutan **{dl['baseline']['sustainability_index']}**\n"
                f"- Setelah Intervensi: Skor Risiko turun menjadi "
                f"**{dl['after_intervention']['environmental_risk_score']}** (`-{dl['risk_reduction']}` poin) | "
                f"Indeks Keberlanjutan meningkat menjadi **{dl['after_intervention']['sustainability_index']}** (`+{dl['sustainability_gain']}` poin)."
            )
            parts.append(
                f"**2. Perbandingan Skenario 5 Tahun:**\n"
                f"- *Business as Usual (BAU)*: `{cmp['bau_risk']}` | *Skenario Intervensi*: `{cmp['intervention_risk']}` | "
                f"*Guncangan Iklim Ekstrem*: `{cmp['adverse_risk']}`\n"
                f"- *Catatan Ketidakpastian*: {fcm['uncertainty_note']}"
            )
            if fcm["emerging_issue_radar"]:
                top_ei = fcm["emerging_issue_radar"][0]
                parts.append(
                    f"**3. Emerging Issue Radar (Risiko Turunan yang Perlu Diantisipasi):**\n"
                    f"- **{top_ei['emerging_issue']}** ({top_ei['time_horizon']}, tingkat keyakinan `{top_ei['confidence']:.0%}`)\n"
                    f"- *Jalur Dampak*: {top_ei['causal_pathway']}\n"
                    f"- *Indikator Pemantauan*: {top_ei['suggested_monitoring_indicator']}"
                )

        elif intent in {"design_program", "monitor_impact"} and "program" in tool_evidence:
            pr = tool_evidence["program"]
            toc = pr["theory_of_change"]
            parts.append(f"### {pr['title']}")
            parts.append(f"**Tujuan Program**: {pr['goal']}")
            parts.append("**Alur Perubahan (Theory of Change):**")
            parts.append("- **Output**: " + "; ".join(toc["outputs"]))
            parts.append("- **Outcome**: " + "; ".join(toc["outcomes"]))
            parts.append("- **Impact**: " + "; ".join(toc["impact"]))
            parts.append(f"**Strategi Keberlanjutan (Exit Strategy)**: {pr['exit_strategy']}")

        else:
            parts.append("### Ringkasan Berbasis Bukti — Knowledge Center RANAH")
            for r in rag_results[:2]:
                parts.append(f"**{r['section']}** (*{r['filename']}*):\n{r['text']}")

        if rag_results:
            cites = ", ".join(dict.fromkeys(f"`{r['filename']}` ({r['section']})" for r in rag_results[:3]))
            parts.append(f"\n---\n**Sumber Referensi**: {cites}")

        return "\n\n".join(parts)

    def _suggest_followups(self, intent: str, domain: str) -> list[str]:
        if intent == "basic_info":
            return [
                f"Buatkan analisis DPSIR untuk isu {domain.replace('_', ' ')}",
                "Simulasikan skenario intervensi 5 tahun dan Emerging Issue Radar",
                "Rancang Theory of Change dan KPI programnya",
            ]
        if intent == "diagnose_system":
            return [
                "Analisis data wilayah untuk melihat korelasi dan anomali",
                "Simulasikan dampak intervensi selama 5 tahun ke depan",
                "Rancang program dan Theory of Change dari diagnosis ini",
            ]
        if intent == "analyze_data":
            return [
                "Simulasikan penurunan risiko jika kita tambah PLTS 40 kW dan kelola sampah 30%",
                "Buatkan peta DPSIR untuk wilayah berisiko tertinggi",
            ]
        if intent == "envision_scenario":
            return [
                "Susun Theory of Change dan strategi mitigasi risiko turunannya",
                "Buat daftar KPI monitoring dari Output hingga Impact",
            ]
        return [
            "Analisis korelasi dan segmentasi kerentanan pada data wilayah",
            "Identifikasi risiko turunan melalui Emerging Issue Radar",
        ]
