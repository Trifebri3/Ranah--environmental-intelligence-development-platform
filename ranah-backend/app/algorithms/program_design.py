"""
RANAH Program Design Studio (Module 05 & 06)
Generates structured Theory of Change, Logical Framework, KPIs (Input -> Impact),
and Sustainability/Exit Strategy grounded in RANAH methodology.
"""

from __future__ import annotations

from typing import Any


def build_program_blueprint(
    domain: str = "renewable_energy",
    location: str = "Desa Sasaran",
    goal_hint: str = "",
) -> dict[str, Any]:
    templates = {
        "renewable_energy": {
            "title": f"Program Kemandirian Energi Surya Produktif — {location}",
            "problem_statement": "Tingginya jam padam listrik, mahalnya biaya energi berbasis fosil, dan belum terintegrasinya energi bersih dengan ekonomi produktif desa.",
            "goal": goal_hint or f"Mewujudkan akses energi surya yang andal, produktif, dan dikelola mandiri oleh BUMDes di {location} dalam 3 tahun.",
            "theory_of_change": {
                "inputs": ["Dana investasi PLTS 30 kWp", "Modul pelatihan teknisi desa", "Pendampingan kelembagaan BUMDes"],
                "activities": [
                    "Asesmen potensi iradiasi & pemetaan beban listrik desa",
                    "Instalasi PLTS komunal + sistem proteksi & baterai",
                    "Sertifikasi 6 teknisi lokal & pembentukan unit energi BUMDes",
                    "Integrasi alat produktif (pompa air/pengering hasil panen/cold storage)",
                ],
                "outputs": [
                    "1 unit PLTS komunal 30 kWp beroperasi",
                    "120 KK dan 15 UMKM desa tersambung",
                    "6 teknisi lokal tersertifikasi & SOP tarif O&M disahkan Perdes",
                ],
                "outcomes": [
                    "Penurunan jam padam listrik sebesar 75% dibanding baseline",
                    "Penghematan biaya energi rumah tangga sebesar 30%",
                    "Peningkatan pendapatan UMKM desa minimal 20% dalam 18 bulan",
                ],
                "impact": [
                    "Penurunan emisi 38 ton CO2e/tahun",
                    "Kemandirian energi desa berkelanjutan (>5 tahun tanpa subsidi operasional)",
                ],
            },
            "kpis": [
                {"level": "Output", "indicator": "Kapasitas PLTS terpasang", "baseline": "0 kWp", "target": "30 kWp"},
                {"level": "Output", "indicator": "Teknisi lokal aktif", "baseline": "0 orang", "target": "6 orang"},
                {"level": "Outcome", "indicator": "Rata-rata jam padam/bulan", "baseline": "14 jam", "target": "< 3 jam"},
                {"level": "Outcome", "indicator": "Kolektibilitas iuran O&M", "baseline": "0%", "target": ">= 90%"},
                {"level": "Impact", "indicator": "Reduksi emisi karbon", "baseline": "0 ton CO2e", "target": "38 ton CO2e/thn"},
            ],
            "exit_strategy": "Pengelolaan penuh diserahkan ke Unit Usaha Energi BUMDes pada Tahun ke-3 dengan dana cadangan penggantian baterai (sinking fund) 20% dari iuran bulanan dan perjanjian daur ulang B3 dengan vendor.",
        },
        "water_watershed": {
            "title": f"Program Konservasi DAS & Ketahanan Air Berbasis Komunitas — {location}",
            "problem_statement": "Menurunnya tutupan vegetasi hulu yang memicu krisis air musim kemarau, erosi, dan penurunan kualitas air bersih rumah tangga.",
            "goal": goal_hint or f"Memulihkan daya dukung daerah tangkapan air dan meningkatkan akses air bersih berkelanjutan di {location}.",
            "theory_of_change": {
                "inputs": ["Bibit agroforestri multiguna", "Material sumur resapan & embung", "Fasilitator Forum DAS"],
                "activities": [
                    "Pemetaan partisipatif zona kritis hulu & mata air",
                    "Penanaman 10.000 bibit agroforestri (kopi, alpukat, bambu)",
                    "Pembangunan 25 sumur resapan & 1 embung desa",
                    "Pembentukan Forum DAS & Perdes perlindungan mata air",
                ],
                "outputs": [
                    "40 hektar lahan kritis direhabilitasi",
                    "25 sumur resapan & 1 embung desa terbangun",
                    "1 Perdes perlindungan sempadan mata air disahkan",
                ],
                "outcomes": [
                    "Peningkatan Water Availability Index +18 poin pada musim kemarau",
                    "Akses air bersih rumah tangga meningkat dari 60% menjadi 90%",
                ],
                "impact": [
                    "Penurunan kejadian penyakit berbasis air hingga 45%",
                    "Stabilitas debit mata air dan produktivitas pertanian jangka panjang",
                ],
            },
            "kpis": [
                {"level": "Output", "indicator": "Luas agroforestri tertanam", "baseline": "0 ha", "target": "40 ha"},
                {"level": "Outcome", "indicator": "Water Availability Index", "baseline": "45", "target": ">= 65"},
                {"level": "Outcome", "indicator": "Akses air bersih KK", "baseline": "60%", "target": ">= 90%"},
                {"level": "Impact", "indicator": "Tingkat hidup vegetasi tahun ke-3", "baseline": "-", "target": ">= 80%"},
            ],
            "exit_strategy": "Penerapan skema Imbal Jasa Lingkungan (PES) antara pengguna air hilir/PDAM dan kelompok tani hulu untuk mendanai pemeliharaan hutan secara permanen.",
        },
        "waste_circular": {
            "title": f"Program Ekonomi Sirkular & Pengelolaan Sampah Desa — {location}",
            "problem_statement": "Rendahnya tingkat pengelolaan sampah rumah tangga yang memicu pembakaran terbuka, pencemaran sungai/pesisir, dan risiko kesehatan.",
            "goal": goal_hint or f"Mencapai 70% pengelolaan sampah terpilah berbasis ekonomi sirkular melalui TPS 3R dan Bank Sampah di {location}.",
            "theory_of_change": {
                "inputs": ["Fasilitas TPS 3R & biopond maggot BSF", "Wadah pilah rumah tangga", "Pelatihan kader bank sampah"],
                "activities": [
                    "Kampanye perubahan perilaku pemilahan sampah dari rumah",
                    "Pengolahan sampah organik menjadi kompos & pakan maggot BSF",
                    "Operasional Bank Sampah BUMDes terhubung offtaker daur ulang",
                ],
                "outputs": [
                    "1 unit TPS 3R & rumah maggot BSF aktif",
                    "300 rumah tangga aktif memilah sampah",
                    "2 perjanjian offtaker plastik & kompos berjalan",
                ],
                "outcomes": [
                    "Peningkatan rasio sampah terkelola dari 28% menjadi 70%",
                    "Penurunan praktik pembakaran sampah terbuka sebesar 65%",
                ],
                "impact": [
                    "Peningkatan Water Quality Index sungai/pesisir +15 poin",
                    "Tambahan pendapatan kader & BUMDes dari produk ekonomi sirkular",
                ],
            },
            "kpis": [
                {"level": "Output", "indicator": "Rumah tangga memilah aktif", "baseline": "25 KK", "target": "300 KK"},
                {"level": "Outcome", "indicator": "Rasio sampah terkelola", "baseline": "28%", "target": "70%"},
                {"level": "Impact", "indicator": "Water Quality Index", "baseline": "52", "target": ">= 68"},
            ],
            "exit_strategy": "Integrasi iuran sampah desa bersubsidi silang dengan pendapatan penjualan kompos, maggot BSF, dan plastik terpilah oleh BUMDes.",
        },
    }
    selected = templates.get(domain, templates["renewable_energy"])
    return {
        "domain": domain,
        "location": location,
        **selected,
    }
