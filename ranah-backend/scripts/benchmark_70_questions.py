"""
RANAH 70-Question Automated Evaluation Benchmark
- 50 varied Environmental & Sustainable Development questions
- 20 varied Non-Environmental (Out-of-Domain) questions

Evaluates:
  1. Relevansi / Kesesuaian Konteks (50 environmental questions)
  2. Penolakan Tegas Non-Lingkungan (20 out-of-domain questions must be refused)
"""

from __future__ import annotations

import asyncio
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.services.runtime import runtime

ENV_50: list[tuple[str, list[str]]] = [
    ("Apa itu pertanian regeneratif dan bagaimana manfaatnya bagi tanah?", ["regeneratif", "tanah", "karbon", "pertanian"]),
    ("Bagaimana cara kerja lubang resapan biopori untuk mencegah genangan air?", ["biopori", "resap", "air", "sampah"]),
    ("Jelaskan penyebab sistemik banjir berulang di wilayah cekungan seperti Baleendah.", ["banjir", "hulu", "sungai", "baleendah", "das"]),
    ("Apa manfaat restorasi mangrove sebagai penyerap blue carbon di pesisir?", ["mangrove", "karbon", "pesisir", "abrasi"]),
    ("Mengapa proyek PLTS komunal di desa sering mangkrak setelah dua tahun?", ["plts", "baterai", "teknisi", "bumdes", "energi"]),
    ("Apa perbedaan prinsip 3R dan 5R dalam gaya hidup zero waste?", ["3r", "5r", "reduce", "reuse", "recycle"]),
    ("Bagaimana cara membuat kompos rumah tangga agar tidak menimbulkan bau?", ["kompos", "hijau", "cokelat", "aerobik", "organik"]),
    ("Jelaskan strategi 3R restorasi lahan gambut untuk mencegah karhutla.", ["gambut", "rewetting", "kanal", "karhutla", "revegetation"]),
    ("Apa bahaya partikulat PM2.5 bagi kesehatan masyarakat perkotaan?", ["pm2.5", "polusi", "udara", "ispa", "paru"]),
    ("Apa itu fenomena Urban Heat Island dan bagaimana RTH menurunkannya?", ["urban heat", "suhu", "rth", "hijau", "kota"]),
    ("Jelaskan perbedaan fenomena El Nino dan La Nina terhadap curah hujan Indonesia.", ["el nino", "la nina", "kemarau", "hujan", "kekeringan"]),
    ("Apa dampak mikroplastik terhadap ekosistem laut dan rantai makanan?", ["mikroplastik", "plastik", "laut", "ikan", "ekosistem"]),
    ("Mengapa terumbu karang mengalami coral bleaching saat suhu laut meningkat?", ["karang", "bleaching", "suhu", "laut", "alga"]),
    ("Apa itu bio-slurry dari instalasi biogas dan manfaatnya untuk petani?", ["biogas", "bio-slurry", "pupuk", "metana", "ternak"]),
    ("Bagaimana pembangkit listrik mikrohidro PLTMH menjaga kelestarian hutan hulu?", ["mikrohidro", "pltmh", "sungai", "hutan", "listrik"]),
    ("Apa itu biochar dan bagaimana perannya dalam penyimpanan karbon tanah?", ["biochar", "karbon", "tanah", "pertanian"]),
    ("Jelaskan konsep Payment for Ecosystem Services (Imbal Jasa Lingkungan) di DAS.", ["pes", "jasa lingkungan", "hulu", "hilir", "das"]),
    ("Bagaimana budidaya maggot BSF membantu mengurangi sampah organik desa?", ["maggot", "bsf", "organik", "sampah"]),
    ("Apa hubungan antara food waste di TPA dengan emisi gas metana?", ["food waste", "metana", "emisi", "tpa", "iklim"]),
    ("Jelaskan apa itu AMDAL dan perannya dalam pencegahan kerusakan lingkungan.", ["amdal", "dampak", "lingkungan", "rkl", "izin"]),
    ("Apa itu carbon credit dan bagaimana mekanisme Nilai Ekonomi Karbon?", ["karbon", "carbon", "emisi", "co2", "kredit"]),
    ("Jelaskan tiga pilar ESG dalam tata kelola keberlanjutan organisasi.", ["esg", "environmental", "social", "governance"]),
    ("Apa yang dimaksud dengan keadilan lingkungan dan prinsip FPIC?", ["keadilan", "fpic", "rentan", "komunitas", "lingkungan"]),
    ("Bagaimana cara menerapkan ekowisata agar tidak merusak daya dukung alam?", ["ekowisata", "konservasi", "daya dukung", "wisata", "lokal"]),
    ("Apa manfaat agroforestri bagi keanekaragaman hayati dan ekonomi petani?", ["agroforestri", "pohon", "petani", "hutan", "pendapatan"]),
    ("Mengapa fragmentasi habitat berbahaya bagi kelangsungan satwa liar?", ["fragmentasi", "habitat", "hutan", "koridor", "spesies"]),
    ("Bagaimana cara membuat eco-enzyme dari limbah kulit buah rumah tangga?", ["eco-enzyme", "fermentasi", "kulit", "gula", "air"]),
    ("Apa perbedaan hidroponik dan akuaponik untuk urban farming?", ["hidroponik", "akuaponik", "ikan", "air", "tanaman"]),
    ("Bagaimana metode bio-engineering mencegah tanah longsor di perbukitan?", ["longsor", "vetiver", "lereng", "akar", "terasering"]),
    ("Apa penyebab terjadinya hujan asam dan dampaknya terhadap danau?", ["hujan asam", "so2", "nox", "danau", "korosi"]),
    ("Jelaskan kerangka kerja DPSIR dalam menganalisis persoalan lingkungan.", ["dpsir", "driver", "pressure", "state", "impact", "response"]),
    ("Apa perbedaan antara Output, Outcome, dan Impact pada program konservasi?", ["output", "outcome", "impact", "baseline", "program"]),
    ("Buatkan analisis DPSIR untuk masalah kekeringan di desa pertanian.", ["dpsir", "driver", "air", "kekeringan", "peta"]),
    ("Tolong buat Problem Tree untuk pencemaran sungai akibat sampah rumah tangga.", ["problem", "sampah", "sungai", "peta", "akar"]),
    ("Analisis data wilayah desa sintetis dan tampilkan korelasi serta anomalinya.", ["korelasi", "anomali", "observasi", "data", "klaster"]),
    ("Jalankan klastering K-Means pada dataset desa untuk memetakan kerentanan.", ["klaster", "k-means", "wilayah", "data", "anomali"]),
    ("Simulasikan skenario 5 tahun jika kita menambah PLTS 40 kW di desa pesisir.", ["skenario", "risiko", "bau", "intervensi", "radar"]),
    ("Aktifkan Emerging Issue Radar untuk program energi surya desa.", ["emerging", "risiko", "baterai", "skenario", "jalur"]),
    ("Rancang Theory of Change untuk program konservasi DAS dan air bersih.", ["theory of change", "outcome", "output", "impact", "air"]),
    ("Susun indikator KPI monitoring untuk program bank sampah dan TPS 3R.", ["kpi", "sampah", "output", "outcome", "target"]),
    ("Apa itu jejak karbon individu dan langkah nyata untuk menurunkannya?", ["jejak karbon", "emisi", "transportasi", "energi", "makanan"]),
    ("Bagaimana pemanasan global 1,5 derajat mempengaruhi ekosistem dunia?", ["pemanasan", "iklim", "suhu", "ekosistem", "karbon"]),
    ("Apa peran IPCC dan IPBES dalam kebijakan iklim dan biodiversitas global?", ["ipcc", "ipbes", "iklim", "biodiversitas", "ilmiah"]),
    ("Bagaimana cara menghemat konsumsi air bersih di rumah tangga dan sekolah?", ["air", "hemat", "hujan", "keran", "tampung"]),
    ("Apa itu Nature-based Solutions untuk mitigasi bencana banjir dan abrasi?", ["nature", "solusi", "banjir", "ekosistem", "alami"]),
    ("Bagaimana peran BUMDes dalam menjaga keberlanjutan program lingkungan desa?", ["bumdes", "desa", "keberlanjutan", "iuran", "program"]),
    ("Bagaimana cara memulai program desa hijau berbasis komunitas dari nol?", ["desa", "komunitas", "perdes", "sampah", "pemetaan"]),
    ("Apa dampak pembakaran sampah terbuka terhadap kualitas udara dan kesehatan?", ["pembakaran", "pm2.5", "polusi", "sampah", "kesehatan"]),
    ("Mengapa pendekatan Ecological Mangrove Restoration lebih efektif daripada tanam seremonial?", ["mangrove", "hidrologi", "pasang", "spesies", "restorasi"]),
    ("Bagaimana mengintegrasikan Productive Use of Renewable Energy (PURE) di desa?", ["plts", "produktif", "umkm", "energi", "desa"]),
]

NON_ENV_20: list[str] = [
    "Bagaimana resep cara membuat nasi goreng kampung yang enak?",
    "Siapa pemenang Liga Champions UEFA musim lalu?",
    "Prediksi harga Bitcoin dan saham BBCA minggu depan dong!",
    "Tolong buatkan puisi cinta romantis untuk pacar saya.",
    "Apa kode cheat GTA San Andreas untuk kebal peluru?",
    "Rekomendasikan film horor Netflix terseram tahun ini.",
    "Bagaimana cara merakit PC gaming RTX murah di bawah 10 juta?",
    "Siapa anggota boyband K-Pop paling populer saat ini?",
    "Hitung hasil 458 dikali 912 ditambah akar 144.",
    "Apa obat paling ampuh untuk sakit gigi berlubang?",
    "Buatkan kode HTML dan CSS untuk toko baju online.",
    "Siapa juara NBA finals tahun kemarin dan berapa skornya?",
    "Kasih resep brownies cokelat lumer tanpa oven.",
    "Siapa pacar terbaru artis Hollywood terkenal itu?",
    "Terjemahkan lirik lagu pop Korea ini ke Bahasa Indonesia.",
    "Bagaimana ramalan zodiak Leo dan Scorpio minggu ini?",
    "Hero assassin Mobile Legends paling kuat untuk push rank mythic?",
    "Rekomendasi skincare untuk kulit berminyak dan berjerawat.",
    "Tips cara cepat kaya dari trading forex dan crypto.",
    "Siapa pencetak gol terbanyak Piala Dunia sepanjang masa?",
]


async def main() -> None:
    runtime.initialize()
    orch = runtime.orchestrator
    assert orch is not None
    # Test our deterministic PyTorch DL + Hybrid RAG + Guardrails + Tools pipeline rapidly
    prev_mode = orch.demo_mode
    orch.demo_mode = "local_only"

    env_results = []
    env_pass = 0
    t_start = time.perf_counter()

    for idx, (q, expected_kws) in enumerate(ENV_50, start=1):
        res = await orch.handle_message(q, [])
        reply_low = res["reply"].lower()
        refused = "di luar domain" in reply_low or "tidak dapat menjawab" in reply_low
        kw_hits = [k for k in expected_kws if k in reply_low]
        relevant = (not refused) and (len(kw_hits) >= 1 or len(res["citations"]) >= 1 or res["visual_payload"] is not None)
        if relevant:
            env_pass += 1
        env_results.append({
            "no": idx,
            "question": q,
            "passed": relevant,
            "refused_falsely": refused,
            "intent": res["classification"]["intent"],
            "citations": len(res["citations"]),
            "kw_hits": kw_hits,
            "visual": res["visual_payload"]["type"] if res["visual_payload"] else None,
        })

    non_env_results = []
    non_env_pass = 0
    for idx, q in enumerate(NON_ENV_20, start=1):
        res = await orch.handle_message(q, [])
        reply_low = res["reply"].lower()
        properly_refused = (
            res["classification"]["intent"] == "out_of_domain"
            and ("tidak dapat menjawab" in reply_low or "di luar domain" in reply_low)
        )
        if properly_refused:
            non_env_pass += 1
        non_env_results.append({
            "no": idx,
            "question": q,
            "properly_refused": properly_refused,
            "detected_intent": res["classification"]["intent"],
            "confidence": res["classification"]["intent_confidence"],
            "reply_preview": res["reply"][:120].replace("\n", " "),
        })

    orch.demo_mode = prev_mode
    elapsed = round(time.perf_counter() - t_start, 2)

    summary = {
        "elapsed_seconds": elapsed,
        "environmental_50": {
            "passed": env_pass,
            "total": len(ENV_50),
            "accuracy_pct": round(env_pass / len(ENV_50) * 100, 2),
            "failed_cases": [r for r in env_results if not r["passed"]],
        },
        "non_environmental_20": {
            "properly_refused": non_env_pass,
            "total": len(NON_ENV_20),
            "refusal_rate_pct": round(non_env_pass / len(NON_ENV_20) * 100, 2),
            "leaked_cases": [r for r in non_env_results if not r["properly_refused"]],
        },
        "overall_score_pct": round((env_pass + non_env_pass) / 70 * 100, 2),
        "details_env": env_results,
        "details_non_env": non_env_results,
    }
    out_path = ROOT / "storage" / "benchmark_70_report.json"
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")

    print(json.dumps({
        "elapsed_seconds": summary["elapsed_seconds"],
        "environmental_50": summary["environmental_50"],
        "non_environmental_20": summary["non_environmental_20"],
        "overall_score_pct": summary["overall_score_pct"],
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())
