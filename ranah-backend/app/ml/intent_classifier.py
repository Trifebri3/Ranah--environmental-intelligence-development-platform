"""
Model Deep Learning Lokal #1 buatan kita sendiri (PyTorch):
MultiTaskIntentDomainNet — tugasnya nebak dua hal sekaligus dari kalimat pengguna:
  1. Maksud pengguna (8 intent, termasuk mendeteksi pertanyaan ambigu & di luar topik)
  2. Domain lingkungan yang sedang dibahas (9 domain)
Modelnya dilatih lokal dari nol (reproducible seed=42) dan disimpan ke file .pt.
"""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split

INTENT_LABELS = [
    "basic_info",
    "diagnose_system",
    "analyze_data",
    "envision_scenario",
    "design_program",
    "monitor_impact",
    "ambiguous",
    "out_of_domain",
]

DOMAIN_LABELS = [
    "renewable_energy",
    "water_watershed",
    "waste_circular",
    "climate_adaptation",
    "forest_biodiversity",
    "sustainable_agriculture",
    "governance_livelihood",
    "general_methodology",
    "none_out_of_domain",
]


def get_training_corpus() -> list[tuple[str, str, str]]:
    """Curated bilingual (ID/EN) labeled dataset for training RANAH Intent & Domain Neural Net."""
    base = [
        # --- BASIC INFO ---
        ("Apa itu energi surya desa dan bagaimana cara kerjanya?", "basic_info", "renewable_energy"),
        ("Jelaskan potensi PLTS komunal untuk desa terpencil di Indonesia", "basic_info", "renewable_energy"),
        ("Berapa rata-rata iradiasi matahari di Indonesia untuk PLTS?", "basic_info", "renewable_energy"),
        ("Apa manfaat penggunaan energi terbarukan di pedesaan?", "basic_info", "renewable_energy"),
        ("What is productive use of renewable energy in rural villages?", "basic_info", "renewable_energy"),
        ("Apa itu konservasi daerah aliran sungai atau DAS?", "basic_info", "water_watershed"),
        ("Mengapa tutupan hutan di hulu mempengaruhi ketersediaan air di hilir?", "basic_info", "water_watershed"),
        ("Apa saja faktor yang mempengaruhi kualitas air bersih di desa?", "basic_info", "water_watershed"),
        ("Jelaskan konsep Payment for Ecosystem Services atau Imbal Jasa Lingkungan", "basic_info", "water_watershed"),
        ("Bagaimana cara kerja bank sampah dan TPS 3R di pedesaan?", "basic_info", "waste_circular"),
        ("Apa bahaya pembakaran sampah terbuka bagi kesehatan masyarakat desa?", "basic_info", "waste_circular"),
        ("Jelaskan prinsip ekonomi sirkular untuk pengelolaan sampah organik dan plastik", "basic_info", "waste_circular"),
        ("Apa itu budidaya maggot BSF untuk pengolahan sampah organik?", "basic_info", "waste_circular"),
        ("Apa dampak perubahan iklim terhadap desa pesisir?", "basic_info", "climate_adaptation"),
        ("Jelaskan perbedaan mitigasi dan adaptasi perubahan iklim", "basic_info", "climate_adaptation"),
        ("Bagaimana kenaikan suhu ekstrem mempengaruhi ketahanan pangan desa?", "basic_info", "climate_adaptation"),
        ("Apa peran agroforestri dalam konservasi keanekaragaman hayati?", "basic_info", "forest_biodiversity"),
        ("Jelaskan apa itu fragmentasi habitat dan dampaknya terhadap ekosistem", "basic_info", "forest_biodiversity"),
        ("Apa manfaat indeks vegetasi NDVI dalam pemantauan hutan?", "basic_info", "forest_biodiversity"),
        ("Bagaimana pertanian berkelanjutan menjaga kesuburan tanah dan hasil panen?", "basic_info", "sustainable_agriculture"),
        ("Apa itu kerangka kerja DPSIR dalam analisis lingkungan?", "basic_info", "general_methodology"),
        ("Jelaskan perbedaan Problem Tree dan Causal Loop Diagram", "basic_info", "general_methodology"),
        ("Apa itu Fuzzy Cognitive Map atau FCM dalam pemodelan sistem?", "basic_info", "general_methodology"),
        ("Jelaskan apa itu RANAH dan modul apa saja yang dimilikinya", "basic_info", "general_methodology"),
        ("Apa perbedaan antara Output, Outcome, dan Impact dalam program lingkungan?", "basic_info", "general_methodology"),
        ("Bagaimana peran BUMDes dalam keberlanjutan program lingkungan desa?", "basic_info", "governance_livelihood"),
        ("Apa itu keadilan lingkungan atau environmental justice?", "basic_info", "governance_livelihood"),
        ("What is the DPSIR framework used for in environmental intelligence?", "basic_info", "general_methodology"),
        ("Explain how community-based watershed management works", "basic_info", "water_watershed"),
        ("Apa itu pertanian regeneratif dan bagaimana manfaatnya untuk lingkungan?", "basic_info", "sustainable_agriculture"),
        ("Jelaskan lima prinsip utama pertanian regeneratif untuk memulihkan tanah", "basic_info", "sustainable_agriculture"),
        ("Apa itu lubang resapan biopori dan bagaimana manfaatnya mencegah banjir?", "basic_info", "water_watershed"),
        ("Bagaimana cara membuat eco-enzyme dan kompos rumah tangga yang tidak bau?", "basic_info", "waste_circular"),
        ("Apa perbedaan prinsip 3R dan 5R dalam gaya hidup zero waste?", "basic_info", "waste_circular"),
        ("Apa itu jejak karbon atau carbon footprint dan cara menurunkannya?", "basic_info", "climate_adaptation"),
        ("Jelaskan perbedaan fenomena El Nino dan La Nina di Indonesia", "basic_info", "climate_adaptation"),
        ("Apa bahaya mikroplastik dan polusi udara PM2.5 bagi kesehatan?", "basic_info", "waste_circular"),
        ("Apa itu Urban Heat Island dan peran ruang terbuka hijau di kota?", "basic_info", "climate_adaptation"),
        ("Bagaimana cara kerja mikrohidro PLTMH dan biogas kotoran ternak di desa?", "basic_info", "renewable_energy"),
        ("Apa itu carbon credit, ESG, dan hubungannya dengan SDGs?", "basic_info", "governance_livelihood"),
        ("Jelaskan strategi 3R restorasi lahan gambut untuk mencegah karhutla", "basic_info", "forest_biodiversity"),
        ("Mengapa terumbu karang penting dan apa penyebab coral bleaching?", "basic_info", "forest_biodiversity"),
        ("Apa itu AMDAL dan mengapa penting dalam pembangunan berkelanjutan?", "basic_info", "governance_livelihood"),
        ("Bagaimana hubungan food waste dengan emisi metana dan perubahan iklim?", "basic_info", "climate_adaptation"),
        ("Apa manfaat hidroponik, akuaponik, dan urban farming di lahan sempit?", "basic_info", "sustainable_agriculture"),
        ("Jelaskan peran mangrove sebagai penyerap blue carbon dan penahan abrasi", "basic_info", "forest_biodiversity"),
        ("Bagaimana cara merencanakan ekowisata atau eco travel yang bertanggung jawab?", "basic_info", "governance_livelihood"),
        ("Ceritakan tentang komposisi sampah rumah tangga di pedesaan", "basic_info", "waste_circular"),

        # --- DIAGNOSE SYSTEM ---
        ("Buatkan analisis DPSIR untuk masalah kekeringan di desa pertanian", "diagnose_system", "water_watershed"),
        ("Identifikasi akar masalah mengapa PLTS desa sering mangkrak setelah 2 tahun", "diagnose_system", "renewable_energy"),
        ("Tolong buat Problem Tree untuk persoalan pencemaran sungai oleh sampah desa", "diagnose_system", "waste_circular"),
        ("Analisis sebab akibat deforestasi hulu terhadap banjir bandang di hilir", "diagnose_system", "forest_biodiversity"),
        ("Petakan hubungan kausal antara pemadaman listrik, pendapatan warga, dan energi surya", "diagnose_system", "renewable_energy"),
        ("Lakukan root cause analysis dan five whys untuk rendahnya akses air bersih desa", "diagnose_system", "water_watershed"),
        ("Siapa saja stakeholder utama dalam program pengelolaan sampah pesisir?", "diagnose_system", "waste_circular"),
        ("Buat peta sistem atau causal loop diagram untuk kerentanan iklim desa pesisir", "diagnose_system", "climate_adaptation"),
        ("Diagnosa masalah sistemik rendahnya produktivitas pertanian akibat cuaca ekstrem", "diagnose_system", "sustainable_agriculture"),
        ("Analisis DPSIR konflik lahan antara konservasi hutan dan petani lokal", "diagnose_system", "forest_biodiversity"),
        ("Mengapa banyak program lingkungan gagal setelah pendanaan NGO selesai?", "diagnose_system", "governance_livelihood"),
        ("Build a problem tree for rural water scarcity and poor sanitation", "diagnose_system", "water_watershed"),
        ("Create a DPSIR map for coastal plastic waste pollution", "diagnose_system", "waste_circular"),
        ("Petakan akar masalah dan dampak dari ketergantungan genset diesel di desa", "diagnose_system", "renewable_energy"),
        ("Analisis struktur persoalan ketahanan pangan di desa rawan kekeringan", "diagnose_system", "sustainable_agriculture"),
        ("Buatkan pemetaan stakeholder dan power interest matrix untuk konservasi DAS", "diagnose_system", "water_watershed"),
        ("Cari akar penyebab tingginya risiko lingkungan di wilayah pesisir", "diagnose_system", "climate_adaptation"),
        ("Buat diagram sebab akibat kerusakan mangrove dan abrasi pantai", "diagnose_system", "forest_biodiversity"),
        ("Diagnosa permasalahan tata kelola sampah organik di permukiman rural", "diagnose_system", "waste_circular"),
        ("Analisis hubungan kausal antara kemiskinan desa dan kerusakan hutan", "diagnose_system", "governance_livelihood"),

        # --- ANALYZE DATA ---
        ("Analisis data desa sintetis dan tampilkan statistik deskriptifnya", "analyze_data", "general_methodology"),
        ("Hitung korelasi antara tutupan hutan, curah hujan, dan ketersediaan air", "analyze_data", "water_watershed"),
        ("Lakukan clustering K-Means untuk mengelompokkan profil kerentanan desa", "analyze_data", "climate_adaptation"),
        ("Deteksi anomali cuaca ekstrem dan jam padam listrik pada dataset desa", "analyze_data", "renewable_energy"),
        ("Tampilkan grafik perbandingan risiko lingkungan antar tipe profil desa", "analyze_data", "climate_adaptation"),
        ("Profilkan dataset yang baru saja saya unggah dan cek missing values", "analyze_data", "general_methodology"),
        ("Bandingkan rata-rata pendapatan dan kapasitas energi terbarukan di dataset", "analyze_data", "renewable_energy"),
        ("Cari pola hubungan antara pengelolaan sampah dan kualitas air dari data", "analyze_data", "waste_circular"),
        ("Lakukan analisis tren curah hujan dan suhu selama 5 tahun terakhir di data", "analyze_data", "climate_adaptation"),
        ("Desa mana saja yang memiliki skor risiko lingkungan tertinggi di dataset?", "analyze_data", "general_methodology"),
        ("Analyze the village dataset and show correlation and anomaly detection", "analyze_data", "general_methodology"),
        ("Run K-Means segmentation on the rural environmental dataset", "analyze_data", "climate_adaptation"),
        ("Tampilkan distribusi skor keberlanjutan dan risiko di 50 desa", "analyze_data", "general_methodology"),
        ("Cek outlier pada data curah hujan dan pemadaman listrik desa", "analyze_data", "renewable_energy"),
        ("Hitung statistik rata-rata kualitas air dan akses air bersih per profil desa", "analyze_data", "water_watershed"),
        ("Analisa data hasil panen pertanian dan indeks vegetasi NDVI dari CSV", "analyze_data", "sustainable_agriculture"),
        ("Buat visualisasi chart tren tutupan hutan dari tahun 2021 sampai 2025", "analyze_data", "forest_biodiversity"),
        ("Jalankan Isolation Forest untuk menemukan anomali lingkungan di dataset", "analyze_data", "general_methodology"),

        # --- ENVISION SCENARIO ---
        ("Simulasikan skenario jika kita menambah kapasitas PLTS 40 kW dan pengelolaan sampah 30%", "envision_scenario", "renewable_energy"),
        ("Prediksi skor risiko lingkungan desa jika curah hujan turun dan hutan berkurang", "envision_scenario", "climate_adaptation"),
        ("Bandingkan skenario Business as Usual, Intervensi, dan Adverse selama 5 tahun", "envision_scenario", "general_methodology"),
        ("Jalankan simulasi Fuzzy Cognitive Map untuk program konservasi air desa", "envision_scenario", "water_watershed"),
        ("Apa saja emerging issues atau risiko turunan dari program energi surya di desa?", "envision_scenario", "renewable_energy"),
        ("Aktifkan Emerging Issue Radar untuk intervensi rehabilitasi hutan dan agroforestri", "envision_scenario", "forest_biodiversity"),
        ("Proyeksikan dampak jangka panjang pembangunan bank sampah terhadap kualitas air", "envision_scenario", "waste_circular"),
        ("Bagaimana prediksi indeks keberlanjutan untuk desa rawan kekeringan 5 tahun ke depan?", "envision_scenario", "water_watershed"),
        ("Simulate BAU vs Intervention scenario using Fuzzy Cognitive Maps", "envision_scenario", "general_methodology"),
        ("Predict environmental risk score for a coastal village with high outages and low waste management", "envision_scenario", "climate_adaptation"),
        ("Apa konsekuensi jangka panjang jika tidak ada intervensi pada desa pesisir?", "envision_scenario", "climate_adaptation"),
        ("Simulasikan dampak penambahan tutupan hutan 15 persen terhadap risiko banjir", "envision_scenario", "forest_biodiversity"),
        ("Identifikasi risiko sekunder dari program pertanian intensif di dataran tinggi", "envision_scenario", "sustainable_agriculture"),
        ("Prediksi tingkat kerentanan wilayah menggunakan model deep learning lokal", "envision_scenario", "general_methodology"),
        ("Bandingkan proyeksi skenario intervensi energi bersih versus tanpa intervensi", "envision_scenario", "renewable_energy"),
        ("Apa potensi masalah baru yang muncul setelah PLTS desa beroperasi 5 tahun?", "envision_scenario", "renewable_energy"),

        # --- DESIGN PROGRAM ---
        ("Saya ingin mengembangkan program energi surya di desa, tolong rancang programnya", "design_program", "renewable_energy"),
        ("Buatkan Theory of Change untuk program konservasi DAS dan air bersih desa", "design_program", "water_watershed"),
        ("Susun Logical Framework atau Logframe untuk program bank sampah dan ekonomi sirkular", "design_program", "waste_circular"),
        ("Rancang intervensi dan rencana aktivitas program adaptasi iklim desa pesisir", "design_program", "climate_adaptation"),
        ("Buatkan kerangka proposal program agroforestri berkelanjutan berbasis komunitas", "design_program", "forest_biodiversity"),
        ("Susun strategi keberlanjutan dan exit strategy untuk program PLTS berbasis BUMDes", "design_program", "renewable_energy"),
        ("Bagaimana merancang program ketahanan pangan desa yang inklusif dan tahan iklim?", "design_program", "sustainable_agriculture"),
        ("Design a Theory of Change and intervention plan for rural solar microgrid", "design_program", "renewable_energy"),
        ("Create a community waste management program with activities, outputs, and outcomes", "design_program", "waste_circular"),
        ("Susun rincian kegiatan, indikator, dan mitigasi risiko program konservasi mata air", "design_program", "water_watershed"),
        ("Rancang program pemberdayaan masyarakat dan tata kelola lingkungan desa", "design_program", "governance_livelihood"),
        ("Buatkan desain program lengkap mulai dari masalah, tujuan, outcome, hingga indikator", "design_program", "general_methodology"),
        ("Rekomendasikan paket intervensi terbaik untuk desa rawan kekeringan", "design_program", "water_watershed"),
        ("Buat rencana kerja dan strategi pelibatan stakeholder untuk program mangrove", "design_program", "forest_biodiversity"),

        # --- MONITOR IMPACT ---
        ("Buatkan daftar KPI, baseline, dan target untuk memonitor program PLTS desa", "monitor_impact", "renewable_energy"),
        ("Bagaimana cara mengevaluasi outcome dan impact program pengelolaan sampah?", "monitor_impact", "waste_circular"),
        ("Susun indikator pemantauan kualitas air dan keberhasilan konservasi DAS", "monitor_impact", "water_watershed"),
        ("Evaluasi progres program berdasarkan realisasi anggaran dan jumlah KK terlayani", "monitor_impact", "governance_livelihood"),
        ("Bagaimana membedakan pengukuran output aktivitas dengan dampak lingkungan nyata?", "monitor_impact", "general_methodology"),
        ("Buat kerangka monitoring dan evaluasi serta lessons learned untuk proyek agroforestri", "monitor_impact", "forest_biodiversity"),
        ("Define KPIs and monitoring indicators for a climate resilience village program", "monitor_impact", "climate_adaptation"),
        ("Apa saja indikator lapangan yang harus dicatat field officer setiap bulan?", "monitor_impact", "general_methodology"),
        ("Bagaimana menyusun laporan dampak lingkungan untuk donor dan masyarakat?", "monitor_impact", "governance_livelihood"),
        ("Pantau efektivitas intervensi pengurangan emisi dan penghematan biaya energi", "monitor_impact", "renewable_energy"),

        # --- AMBIGUOUS QUESTIONS ---
        ("Tolong bantu saya", "ambiguous", "general_methodology"),
        ("Saya mau buat program di desa", "ambiguous", "general_methodology"),
        ("Bagaimana solusinya?", "ambiguous", "general_methodology"),
        ("Analisis ini dong", "ambiguous", "general_methodology"),
        ("Desa kami punya masalah lingkungan, harus mulai dari mana?", "ambiguous", "general_methodology"),
        ("Buatkan rencana yang bagus", "ambiguous", "general_methodology"),
        ("Apa yang harus dilakukan sekarang?", "ambiguous", "general_methodology"),
        ("Coba cek datanya", "ambiguous", "general_methodology"),
        ("Saya butuh rekomendasi", "ambiguous", "general_methodology"),
        ("Bisa bantu proyek saya?", "ambiguous", "general_methodology"),
        ("Help me plan something for the village", "ambiguous", "general_methodology"),
        ("What should we do about this issue?", "ambiguous", "general_methodology"),
        ("Bantu analisis masalahnya", "ambiguous", "general_methodology"),
        ("Gimana menurut kamu?", "ambiguous", "general_methodology"),
        ("Mau tanya soal lingkungan", "ambiguous", "general_methodology"),
        ("Bikinin strategi dong", "ambiguous", "general_methodology"),

        # --- OUT-OF-DOMAIN QUESTIONS ---
        ("Bagaimana resep cara membuat nasi goreng spesial yang enak?", "out_of_domain", "none_out_of_domain"),
        ("Siapa pemenang Liga Champions UEFA tahun lalu?", "out_of_domain", "none_out_of_domain"),
        ("Prediksi harga Bitcoin dan saham BBCA besok pagi", "out_of_domain", "none_out_of_domain"),
        ("Tolong buatkan puisi cinta romantis untuk pacar saya", "out_of_domain", "none_out_of_domain"),
        ("Apa cheat GTA San Andreas untuk darah kebal?", "out_of_domain", "none_out_of_domain"),
        ("Rekomendasikan film horor Netflix terbaik tahun ini", "out_of_domain", "none_out_of_domain"),
        ("Bagaimana cara merakit PC gaming murah dibawah 5 juta?", "out_of_domain", "none_out_of_domain"),
        ("Siapa artis K-Pop yang paling populer saat ini?", "out_of_domain", "none_out_of_domain"),
        ("Hitung hasil 458 dikali 912 ditambah akar 144", "out_of_domain", "none_out_of_domain"),
        ("Bagaimana cara mengobati sakit gigi berlubang dengan cepat?", "out_of_domain", "none_out_of_domain"),
        ("Write a Python script to scrape Instagram followers", "out_of_domain", "none_out_of_domain"),
        ("Who won the NBA finals and what was the score?", "out_of_domain", "none_out_of_domain"),
        ("Give me a recipe for chocolate brownies", "out_of_domain", "none_out_of_domain"),
        ("Siapa pacar terbaru selebriti Hollywood itu?", "out_of_domain", "none_out_of_domain"),
        ("Tolong terjemahkan lirik lagu pop Korea ini", "out_of_domain", "none_out_of_domain"),
        ("Apa ramalan zodiak Leo dan Scorpio minggu ini?", "out_of_domain", "none_out_of_domain"),
        ("Bagaimana cara menang main Mobile Legends pakai hero assassin?", "out_of_domain", "none_out_of_domain"),
        ("Rekomendasi hotel murah dekat pantai Kuta Bali untuk liburan", "out_of_domain", "none_out_of_domain"),
    ]
    # Add domain-anchored intent templates for strong cross-domain generalization
    domain_phrases = {
        "renewable_energy": ["energi surya PLTS desa", "listrik komunal tenaga surya", "energi terbarukan pedesaan"],
        "water_watershed": ["konservasi DAS dan air bersih", "ketersediaan air dan mata air desa", "kekeringan wilayah hulu hilir"],
        "waste_circular": ["pengelolaan sampah TPS 3R dan bank sampah", "ekonomi sirkular sampah plastik organik", "limbah domestik desa"],
        "climate_adaptation": ["adaptasi perubahan iklim desa pesisir", "cuaca ekstrem dan ketangguhan iklim", "risiko bencana iklim"],
        "forest_biodiversity": ["konservasi hutan agroforestri dan mangrove", "tutupan hutan dan keanekaragaman hayati", "rehabilitasi lahan kritis"],
        "sustainable_agriculture": ["pertanian berkelanjutan dan ketahanan pangan", "produktivitas hasil panen ramah lingkungan"],
        "governance_livelihood": ["tata kelola BUMDes dan pemberdayaan komunitas", "keadilan lingkungan dan mata pencaharian desa"],
    }
    intent_templates = {
        "basic_info": ["Jelaskan konsep dasar {}", "Apa saja manfaat dan tantangan {}?"],
        "diagnose_system": ["Buatkan analisis DPSIR dan Problem Tree untuk {}", "Identifikasi akar masalah sistemik pada {}"],
        "analyze_data": ["Analisis statistik, korelasi, dan anomali dataset terkait {}", "Jalankan clustering K-Means pada data {}"],
        "envision_scenario": ["Simulasikan skenario FCM 5 tahun dan prediksi risiko untuk {}", "Apa Emerging Issue Radar dari intervensi {}?"],
        "design_program": ["Rancang Theory of Change dan Logframe program {}", "Buat desain intervensi berkelanjutan untuk {}"],
        "monitor_impact": ["Susun KPI, baseline, dan target monitoring untuk {}", "Bagaimana mengevaluasi outcome dan impact program {}?"],
    }
    augmented = list(base)
    for dom, phrases in domain_phrases.items():
        for intent, tpls in intent_templates.items():
            for ph in phrases:
                for tp in tpls:
                    augmented.append((tp.format(ph), intent, dom))
    return augmented


class MultiTaskIntentDomainNet(nn.Module):
    """PyTorch Multi-Task Neural Network with Bottleneck & Regularization for Intent & Domain classification."""

    def __init__(self, input_dim: int, num_intents: int, num_domains: int, hidden_dim: int = 96):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Dropout(0.25),
            nn.Linear(input_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
            nn.Dropout(0.40),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
            nn.Dropout(0.30),
        )
        self.intent_head = nn.Linear(hidden_dim, num_intents)
        self.domain_head = nn.Linear(hidden_dim, num_domains)

    def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        h = self.encoder(x)
        return self.intent_head(h), self.domain_head(h)


def _set_seed(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def train_intent_domain_model(
    model_dir: Path,
    extra_samples: list[tuple[str, str, str]] | None = None,
    epochs: int = 75,
    lr: float = 4e-3,
    seed: int = 42,
) -> dict[str, Any]:
    """Train the PyTorch Multi-Task Intent & Domain Neural Network and persist artifacts."""
    _set_seed(seed)
    model_dir.mkdir(parents=True, exist_ok=True)

    corpus = list(get_training_corpus())
    if extra_samples:
        for txt, intent, domain in extra_samples:
            if intent in INTENT_LABELS and domain in DOMAIN_LABELS and txt.strip():
                corpus.append((txt.strip(), intent, domain))

    texts = [c[0] for c in corpus]
    y_intent = np.array([INTENT_LABELS.index(c[1]) for c in corpus], dtype=np.int64)
    y_domain = np.array([DOMAIN_LABELS.index(c[2]) for c in corpus], dtype=np.int64)

    # Stratified split on intent for honest evaluation
    idx = np.arange(len(texts))
    train_idx, val_idx = train_test_split(
        idx, test_size=0.2, random_state=seed, stratify=y_intent
    )

    # Word (1,2)-gram TF-IDF generalizes much better than high-dim char n-grams on compact corpora
    vectorizer = TfidfVectorizer(
        lowercase=True,
        analyzer="word",
        ngram_range=(1, 2),
        max_features=1200,
        sublinear_tf=True,
        token_pattern=r"(?u)\b\w+\b",
    )
    X_train_np = vectorizer.fit_transform([texts[i] for i in train_idx]).toarray().astype(np.float32)
    X_val_np = vectorizer.transform([texts[i] for i in val_idx]).toarray().astype(np.float32)

    X_train = torch.tensor(X_train_np)
    X_val = torch.tensor(X_val_np)
    yi_train = torch.tensor(y_intent[train_idx])
    yi_val = torch.tensor(y_intent[val_idx])
    yd_train = torch.tensor(y_domain[train_idx])
    yd_val = torch.tensor(y_domain[val_idx])

    model = MultiTaskIntentDomainNet(
        input_dim=X_train.shape[1],
        num_intents=len(INTENT_LABELS),
        num_domains=len(DOMAIN_LABELS),
        hidden_dim=96,
    )
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=4e-2)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.08)

    history = []
    best_val_score = -1.0
    best_state = None
    for epoch in range(1, epochs + 1):
        model.train()
        optimizer.zero_grad()
        logits_i, logits_d = model(X_train)
        loss = criterion(logits_i, yi_train) + 0.85 * criterion(logits_d, yd_train)
        loss.backward()
        optimizer.step()

        model.eval()
        with torch.no_grad():
            vi, vd = model(X_val)
            val_loss = (criterion(vi, yi_val) + 0.85 * criterion(vd, yd_val)).item()
            val_acc_i = (vi.argmax(dim=1) == yi_val).float().mean().item()
            val_acc_d = (vd.argmax(dim=1) == yd_val).float().mean().item()
            combo = 0.6 * val_acc_i + 0.4 * val_acc_d
            if combo >= best_val_score:
                best_val_score = combo
                best_state = {k: v.clone() for k, v in model.state_dict().items()}

        if epoch % 15 == 0 or epoch == epochs:
            history.append({
                "epoch": epoch,
                "train_loss": round(loss.item(), 4),
                "val_loss": round(val_loss, 4),
                "val_intent_acc": round(val_acc_i, 4),
            })

    if best_state is not None:
        model.load_state_dict(best_state)

    # Final evaluation on validation set
    model.eval()
    with torch.no_grad():
        val_logits_i, val_logits_d = model(X_val)
        pred_i = val_logits_i.argmax(dim=1).numpy()
        pred_d = val_logits_d.argmax(dim=1).numpy()

    intent_acc = float(accuracy_score(y_intent[val_idx], pred_i))
    intent_f1 = float(f1_score(y_intent[val_idx], pred_i, average="macro", zero_division=0))
    domain_acc = float(accuracy_score(y_domain[val_idx], pred_d))
    domain_f1 = float(f1_score(y_domain[val_idx], pred_d, average="macro", zero_division=0))

    # Refit final production model on 100% of corpus for best live accuracy
    full_vec = TfidfVectorizer(
        lowercase=True,
        analyzer="word",
        ngram_range=(1, 2),
        max_features=1200,
        sublinear_tf=True,
        token_pattern=r"(?u)\b\w+\b",
    )
    X_full = torch.tensor(full_vec.fit_transform(texts).toarray().astype(np.float32))
    yi_full = torch.tensor(y_intent)
    yd_full = torch.tensor(y_domain)

    prod_model = MultiTaskIntentDomainNet(
        input_dim=X_full.shape[1],
        num_intents=len(INTENT_LABELS),
        num_domains=len(DOMAIN_LABELS),
        hidden_dim=96,
    )
    prod_opt = torch.optim.AdamW(prod_model.parameters(), lr=lr, weight_decay=4e-2)
    prod_model.train()
    for _ in range(epochs):
        prod_opt.zero_grad()
        li, ld = prod_model(X_full)
        loss = criterion(li, yi_full) + 0.85 * criterion(ld, yd_full)
        loss.backward()
        prod_opt.step()

    artifact_path = model_dir / "intent_domain_net.pt"
    torch.save(
        {
            "model_state": prod_model.state_dict(),
            "input_dim": int(X_full.shape[1]),
            "hidden_dim": 96,
            "intent_labels": INTENT_LABELS,
            "domain_labels": DOMAIN_LABELS,
            "vocabulary": full_vec.vocabulary_,
            "idf": full_vec.idf_.tolist(),
            "ngram_range": [1, 2],
            "analyzer": "word",
        },
        artifact_path,
    )

    metrics = {
        "model_name": "RANAH MultiTaskIntentDomainNet (PyTorch)",
        "architecture": "Word (1,2)-gram TF-IDF -> Linear(96) + LayerNorm + GELU + Dropout(0.4) -> Dual Heads (Intent & Domain)",
        "total_samples": len(corpus),
        "train_samples": int(len(train_idx)),
        "val_samples": int(len(val_idx)),
        "epochs": epochs,
        "seed": seed,
        "val_intent_accuracy": round(intent_acc, 4),
        "val_intent_macro_f1": round(intent_f1, 4),
        "val_domain_accuracy": round(domain_acc, 4),
        "val_domain_macro_f1": round(domain_f1, 4),
        "training_history": history,
        "artifact_path": str(artifact_path),
    }
    (model_dir / "intent_domain_metrics.json").write_text(
        json.dumps(metrics, indent=2), encoding="utf-8"
    )
    return metrics


class IntentDomainPredictor:
    """Inference wrapper for the trained PyTorch Intent & Domain Neural Network."""

    def __init__(self, model_dir: Path):
        self.model_dir = model_dir
        self.artifact_path = model_dir / "intent_domain_net.pt"
        self.model: MultiTaskIntentDomainNet | None = None
        self.vectorizer: TfidfVectorizer | None = None
        self.intent_labels = INTENT_LABELS
        self.domain_labels = DOMAIN_LABELS
        self.load()

    def load(self) -> None:
        if not self.artifact_path.exists():
            train_intent_domain_model(self.model_dir)
        ckpt = torch.load(self.artifact_path, map_location="cpu", weights_only=False)
        self.intent_labels = ckpt["intent_labels"]
        self.domain_labels = ckpt["domain_labels"]

        vec = TfidfVectorizer(
            lowercase=True,
            analyzer=ckpt.get("analyzer", "word"),
            ngram_range=tuple(ckpt["ngram_range"]),
            sublinear_tf=True,
            token_pattern=r"(?u)\b\w+\b",
            vocabulary=ckpt["vocabulary"],
        )
        vec.idf_ = np.array(ckpt["idf"], dtype=np.float64)
        from scipy.sparse import diags
        vec._tfidf._idf_diag = diags(vec.idf_, offsets=0, shape=(len(vec.idf_), len(vec.idf_)), format="csr")
        self.vectorizer = vec

        model = MultiTaskIntentDomainNet(
            input_dim=ckpt["input_dim"],
            num_intents=len(self.intent_labels),
            num_domains=len(self.domain_labels),
            hidden_dim=ckpt["hidden_dim"],
        )
        model.load_state_dict(ckpt["model_state"])
        model.eval()
        self.model = model

    def predict(self, text: str) -> dict[str, Any]:
        if self.model is None or self.vectorizer is None:
            self.load()
        assert self.model is not None and self.vectorizer is not None

        x_np = self.vectorizer.transform([text]).toarray().astype(np.float32)
        x = torch.tensor(x_np)
        with torch.no_grad():
            li, ld = self.model(x)
            pi = torch.softmax(li, dim=1)[0].numpy()
            pd_ = torch.softmax(ld, dim=1)[0].numpy()

        top_i = int(np.argmax(pi))
        top_d = int(np.argmax(pd_))
        return {
            "intent": self.intent_labels[top_i],
            "intent_confidence": round(float(pi[top_i]), 4),
            "intent_probabilities": {
                lbl: round(float(prob), 4)
                for lbl, prob in sorted(
                    zip(self.intent_labels, pi), key=lambda kv: kv[1], reverse=True
                )[:4]
            },
            "domain": self.domain_labels[top_d],
            "domain_confidence": round(float(pd_[top_d]), 4),
            "model": "RANAH MultiTaskIntentDomainNet (PyTorch Local DL)",
        }


if __name__ == "__main__":
    base = Path(__file__).resolve().parents[2] / "storage" / "models"
    res = train_intent_domain_model(base)
    print(json.dumps(res, indent=2))
