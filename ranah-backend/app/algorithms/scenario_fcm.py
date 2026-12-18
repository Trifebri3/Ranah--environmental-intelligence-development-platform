"""
RANAH Scenario Intelligence Engine:
1. Fuzzy Cognitive Maps (FCM) Iterative Simulation: A(t+1) = sigmoid(A(t) * W)
   Comparing Business as Usual (BAU), Intervention, and Adverse Climate Shock.
2. Emerging Issue Radar (Signature Feature of RANAH):
   Identifies secondary risks, causal pathways, confidence, uncertainty, and monitoring KPIs.
"""

from __future__ import annotations

from typing import Any
import numpy as np


def _sigmoid(x: np.ndarray, lam: float = 2.2) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-lam * x))


def run_fcm_simulation(
    domain: str = "renewable_energy",
    horizon_years: int = 5,
    intervention_strength: float = 0.70,
) -> dict[str, Any]:
    """
    Simulate 3 scenarios (BAU, Intervention, Adverse) using a documented
    Fuzzy Cognitive Map weight matrix W over horizon_years steps.
    """
    concepts = [
        "Tekanan Iklim & Cuaca",
        "Kualitas Ekosistem & Air",
        "Kapasitas Energi Bersih",
        "Tata Kelola & Partisipasi",
        "Kesejahteraan Ekonomi",
        "Indeks Risiko Lingkungan",
    ]
    # Documented expert-prior weight matrix W (i -> j)
    W = np.array([
        [ 0.10, -0.45, -0.10,  0.00, -0.30,  0.65],  # Tekanan Iklim
        [ 0.00,  0.20,  0.10,  0.15,  0.40, -0.55],  # Kualitas Ekosistem & Air
        [-0.15,  0.15,  0.20,  0.20,  0.45, -0.35],  # Kapasitas Energi Bersih
        [ 0.00,  0.40,  0.35,  0.25,  0.35, -0.40],  # Tata Kelola & Partisipasi
        [ 0.00,  0.10,  0.25,  0.30,  0.20, -0.30],  # Kesejahteraan Ekonomi
        [ 0.15, -0.35, -0.10, -0.20, -0.40,  0.15],  # Indeks Risiko Lingkungan
    ], dtype=np.float64)

    years = [f"Tahun {y}" for y in range(0, horizon_years + 1)]

    def simulate_path(init_state: np.ndarray, clamp: dict[int, float]) -> list[float]:
        state = init_state.copy()
        risk_series = [round(float(state[5] * 100.0), 2)]
        for _ in range(horizon_years):
            nxt = _sigmoid(state @ W)
            for idx, val in clamp.items():
                nxt[idx] = val
            # Blend inertia for realistic multi-year dynamics
            state = 0.45 * state + 0.55 * nxt
            risk_series.append(round(float(np.clip(state[5] * 100.0, 5.0, 98.0)), 2))
        return risk_series

    # Baseline initial state (normalized 0..1)
    init = np.array([0.55, 0.48, 0.30, 0.42, 0.46, 0.58], dtype=np.float64)

    bau = simulate_path(init, clamp={0: 0.62, 2: 0.30, 3: 0.40})
    interv_val = float(np.clip(0.45 + 0.45 * intervention_strength, 0.5, 0.92))
    intervention = simulate_path(init, clamp={0: 0.55, 2: interv_val, 3: interv_val})
    adverse = simulate_path(init, clamp={0: 0.85, 2: 0.22, 3: 0.30})

    emerging_issues = get_emerging_issues(domain)

    return {
        "method": "Fuzzy Cognitive Map (FCM) — A(t+1) = sigmoid(A(t) * W)",
        "domain": domain,
        "horizon_years": horizon_years,
        "provenance": "SIMULATION_EXPERT_PRIOR_WEIGHTS",
        "assumptions": [
            "Bobot matriks kausal berasal dari prior metodologi sistemik (bukan hasil observasi empiris lapangan langsung).",
            f"Kekuatan intervensi diasumsikan sebesar {int(intervention_strength * 100)}% mencakup kapasitas teknis dan tata kelola BUMDes/komunitas.",
            "Skenario Adverse memodelkan lonjakan tekanan cuaca ekstrem hingga 85% tanpa mitigasi tambahan.",
        ],
        "uncertainty_note": "Rentang ketidakpastian proyeksi ±6.5 poin risiko akibat variabilitas iklim lokal dan tingkat adopsi komunitas.",
        "concepts": concepts,
        "chart": {
            "type": "line",
            "title": f"Proyeksi Skor Risiko Lingkungan ({horizon_years} Tahun) — FCM Simulation",
            "categories": years,
            "series": [
                {"name": "Business as Usual (BAU)", "data": bau},
                {"name": "Intervention Scenario", "data": intervention},
                {"name": "Adverse Climate Shock", "data": adverse},
            ],
        },
        "final_year_comparison": {
            "bau_risk": bau[-1],
            "intervention_risk": intervention[-1],
            "adverse_risk": adverse[-1],
            "risk_reduction_vs_bau": round(bau[-1] - intervention[-1], 2),
        },
        "emerging_issue_radar": emerging_issues,
    }


def get_emerging_issues(domain: str) -> list[dict[str, Any]]:
    """RANAH Signature Feature: Emerging Issue Radar."""
    catalog: dict[str, list[dict[str, Any]]] = {
        "renewable_energy": [
            {
                "emerging_issue": "Akumulasi Limbah B3 Baterai PLTS Pasca 5–8 Tahun",
                "related_intervention": "Pembangunan PLTS Komunal Desa",
                "triggering_factor": "Siklus umur baterai lithium/VRLA tanpa skema daur ulang resmi",
                "causal_pathway": "Adopsi PLTS -> Penggantian baterai tahun ke-6 -> Pembuangan tidak aman -> Pencemaran tanah/air",
                "potential_impact": "Kontaminasi logam berat lokal & terhentinya layanan listrik",
                "time_horizon": "Long-term (5–10 tahun)",
                "classification": "RISIKO TERIDENTIFIKASI (Evidence-backed)",
                "confidence": 0.88,
                "uncertainty": "Tergantung kontrak EPR dengan vendor baterai",
                "suggested_monitoring_indicator": "Persentase dana cadangan baterai & MoU pengembalian limbah B3",
            },
            {
                "emerging_issue": "Ketimpangan Akses Energi Produktif Antar Kelompok Ekonomi",
                "related_intervention": "Integrasi PURE (Productive Use of Renewable Energy)",
                "triggering_factor": "Tarif listrik komunal tidak disertai subsidi silang rumah tangga miskin",
                "causal_pathway": "Listrik masuk -> Pemilik modal dominasi alat produktif -> Kesenjangan pendapatan melebar",
                "potential_impact": "Resistensi sosial dan rendahnya kolektibilitas iuran O&M",
                "time_horizon": "Medium-term (1–5 tahun)",
                "classification": "HIPOTESIS SOSIAL",
                "confidence": 0.74,
                "uncertainty": "Sangat bergantung pada tata kelola inklusif BUMDes",
                "suggested_monitoring_indicator": "Rasio KK miskin yang menerima manfaat produktif PLTS",
            },
        ],
        "water_watershed": [
            {
                "emerging_issue": "Konflik Lahan Transisi pada Zona Rehabilitasi Hulu",
                "related_intervention": "Rehabilitasi Hutan & Sempadan Mata Air",
                "triggering_factor": "Pembatasan lahan garapan musiman petani sebelum tanaman agroforestri panen",
                "causal_pathway": "Penanaman pohon konservasi -> Penurunan pendapatan jangka pendek petani -> Perambahan ulang",
                "potential_impact": "Kegagalan tingkat hidup bibit (<40%) dan konflik horizontal",
                "time_horizon": "Short-term (0–1 tahun)",
                "classification": "RISIKO TERIDENTIFIKASI (Evidence-backed)",
                "confidence": 0.86,
                "uncertainty": "Dapat ditekan dengan skema tanaman sela & insentif PES",
                "suggested_monitoring_indicator": "Tingkat kelangsungan hidup bibit & pendapatan transisi petani hulu",
            },
        ],
        "waste_circular": [
            {
                "emerging_issue": "Fluktuasi Harga Offtaker Plastik & Penumpukan Residu TPS 3R",
                "related_intervention": "Bank Sampah & TPS 3R Desa",
                "triggering_factor": "Harga beli plastik daur ulang turun sementara residu tidak terangkut pemda",
                "causal_pathway": "Harga offtaker jatuh -> Insentif nasabah turun -> Pemilahan berhenti -> TPS 3R jadi TPS liar",
                "potential_impact": "Menurunnya partisipasi warga dan kembalinya praktik pembakaran terbuka",
                "time_horizon": "Medium-term (1–5 tahun)",
                "classification": "RISIKO OPERASIONAL",
                "confidence": 0.82,
                "uncertainty": "Dapat dimitigasi dengan diversifikasi produk kompos/maggot BSF",
                "suggested_monitoring_indicator": "Rasio sampah terkelola vs residu terangkut per bulan",
            },
        ],
    }
    return catalog.get(domain, catalog["renewable_energy"] + catalog["water_watershed"])
