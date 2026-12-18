"""
RANAH Systems Thinking Engine
Generates interactive DPSIR, Problem Tree, and Causal Loop Diagrams (CLD)
with NetworkX graph centrality metrics to identify high-leverage intervention points.
"""

from __future__ import annotations

from typing import Any
import networkx as nx


DOMAIN_TEMPLATES: dict[str, dict[str, Any]] = {
    "renewable_energy": {
        "title": "Sistem Energi Surya & Kemandirian Listrik Desa",
        "dpsir": [
            ("d1", "Kebutuhan Elektrifikasi & Biaya Diesel Tinggi", "Driver", 60, 80),
            ("p1", "Ketergantungan Genset Fosil & Beban Puncak", "Pressure", 310, 80),
            ("s1", "Jam Padam Tinggi & Biaya Energi Mahal", "State", 560, 80),
            ("i1", "Stagnasi UMKM Desa & Emisi Karbon Lokal", "Impact", 810, 80),
            ("r1", "PLTS Komunal BUMDes + Teknisi Lokal + PURE", "Response", 560, 250),
            ("r2", "Dana Cadangan & Daur Ulang Baterai B3", "Response", 310, 250),
        ],
        "edges": [
            ("d1", "p1", "memicu", "+"),
            ("p1", "s1", "menyebabkan", "+"),
            ("s1", "i1", "berdampak", "+"),
            ("r1", "p1", "menurunkan", "-"),
            ("r1", "s1", "memperbaiki", "-"),
            ("r2", "r1", "menjamin keberlanjutan", "+"),
        ],
    },
    "water_watershed": {
        "title": "Sistem Konservasi DAS & Ketahanan Air Desa",
        "dpsir": [
            ("d1", "Alih Fungsi Lahan Hulu & Perubahan Iklim", "Driver", 60, 80),
            ("p1", "Penurunan Tutupan Hutan & Erosi Tanah", "Pressure", 310, 80),
            ("s1", "Debit Mata Air Menurun & Kualitas Air Rendah", "State", 560, 80),
            ("i1", "Kekeringan Musiman, Gagal Panen & Stunting", "Impact", 810, 80),
            ("r1", "Agroforestri Hulu + Sumur Resapan + PES", "Response", 310, 250),
            ("r2", "Embung Desa & Tata Kelola Forum DAS", "Response", 560, 250),
        ],
        "edges": [
            ("d1", "p1", "mendorong", "+"),
            ("p1", "s1", "memperburuk", "+"),
            ("s1", "i1", "mengakibatkan", "+"),
            ("r1", "p1", "memulihkan", "-"),
            ("r2", "s1", "menstabilkan", "-"),
            ("r1", "r2", "memperkuat", "+"),
        ],
    },
    "waste_circular": {
        "title": "Sistem Pengelolaan Sampah & Ekonomi Sirkular Desa",
        "dpsir": [
            ("d1", "Pertumbuhan Konsumsi & Minim Layanan Sampah", "Driver", 60, 80),
            ("p1", "Pembakaran Terbuka & Pembuangan ke Sungai", "Pressure", 310, 80),
            ("s1", "Pencemaran Air, Polusi PM2.5 & Sampah Pesisir", "State", 560, 80),
            ("i1", "Penyakit ISPA/Diare & Penurunan Hasil Nelayan", "Impact", 810, 80),
            ("r1", "Pemilahan Rumah Tangga + TPS 3R + Maggot BSF", "Response", 310, 250),
            ("r2", "Bank Sampah BUMDes & Kemitraan Offtaker", "Response", 560, 250),
        ],
        "edges": [
            ("d1", "p1", "memicu", "+"),
            ("p1", "s1", "mencemari", "+"),
            ("s1", "i1", "merugikan", "+"),
            ("r1", "p1", "mengurangi", "-"),
            ("r2", "r1", "memberi insentif", "+"),
            ("r1", "s1", "memulihkan", "-"),
        ],
    },
    "climate_adaptation": {
        "title": "Sistem Adaptasi Perubahan Iklim & Ketangguhan Desa",
        "dpsir": [
            ("d1", "Pemanasan Global & Variabilitas Monsun", "Driver", 60, 80),
            ("p1", "Cuaca Ekstrem, Rob Pesisir & Kemarau Panjang", "Pressure", 310, 80),
            ("s1", "Kerentanan Infrastruktur & Degradasi Lahan", "State", 560, 80),
            ("i1", "Kerugian Ekonomi & Risiko Kemiskinan Baru", "Impact", 810, 80),
            ("r1", "Sistem Peringatan Dini & Infrastruktur Hijau", "Response", 310, 250),
            ("r2", "Diversifikasi Mata Pencaharian Tahan Iklim", "Response", 560, 250),
        ],
        "edges": [
            ("d1", "p1", "meningkatkan", "+"),
            ("p1", "s1", "menekan", "+"),
            ("s1", "i1", "menimbulkan", "+"),
            ("r1", "s1", "mengurangi kerentanan", "-"),
            ("r2", "i1", "menekan dampak", "-"),
            ("r1", "r2", "mendukung", "+"),
        ],
    },
    "environmental_governance": {
        "title": "Sistem Tata Kelola & Keadilan Lingkungan Wilayah",
        "dpsir": [
            ("d1", "Tekanan Ekonomi & Lemahnya Pengawasan Izin", "Driver", 60, 80),
            ("p1", "Aktivitas Eksploitatif / Ilegal di Dekat Pemukiman", "Pressure", 310, 80),
            ("s1", "Kerusakan Lahan, Pencemaran Air & Polusi Kebisingan", "State", 560, 80),
            ("i1", "Risiko Keselamatan, Kesehatan Warga & Konflik Sosial", "Impact", 810, 80),
            ("r1", "Dokumentasi Bukti & Pelaporan Resmi (Gakkum KLHK/ESDM)", "Response", 310, 250),
            ("r2", "Penertiban, Pemulihan Ekosistem & Pengawasan Komunitas", "Response", 560, 250),
        ],
        "edges": [
            ("d1", "p1", "mendorong", "+"),
            ("p1", "s1", "merusak", "+"),
            ("s1", "i1", "mengancam", "+"),
            ("r1", "p1", "menghentikan", "-"),
            ("r2", "s1", "memulihkan", "-"),
            ("r1", "r2", "memperkuat", "+"),
        ],
    },
}


def build_systems_map(
    domain: str = "renewable_energy",
    map_type: str = "DPSIR",
    custom_topic: str | None = None,
    dynamic_spec: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Build React Flow compatible nodes/edges + NetworkX leverage-point metrics."""
    key = domain if domain in DOMAIN_TEMPLATES else "climate_adaptation"
    tpl = DOMAIN_TEMPLATES[key]
    title = custom_topic or tpl["title"]
    dpsir_nodes = tpl["dpsir"]

    if dynamic_spec and all(dynamic_spec.get(k) for k in ("driver", "pressure", "state", "impact", "response_1", "response_2")):
        title = dynamic_spec.get("title") or title
        dpsir_nodes = [
            ("d1", str(dynamic_spec["driver"])[:95], "Driver", 60, 80),
            ("p1", str(dynamic_spec["pressure"])[:95], "Pressure", 310, 80),
            ("s1", str(dynamic_spec["state"])[:95], "State", 560, 80),
            ("i1", str(dynamic_spec["impact"])[:95], "Impact", 810, 80),
            ("r1", str(dynamic_spec["response_1"])[:95], "Response", 310, 250),
            ("r2", str(dynamic_spec["response_2"])[:95], "Response", 560, 250),
        ]

    G = nx.DiGraph()
    nodes = []
    for nid, label, category, x, y in dpsir_nodes:
        role_label = category
        if map_type.upper() == "PROBLEM_TREE":
            mapping = {
                "Driver": "Root Cause",
                "Pressure": "Direct Cause",
                "State": "Core Problem",
                "Impact": "Effect",
                "Response": "Intervention",
            }
            role_label = mapping.get(category, category)
        G.add_node(nid, label=label, category=role_label)
        nodes.append({
            "id": nid,
            "type": "default",
            "position": {"x": x, "y": y},
            "data": {
                "label": label,
                "category": role_label,
                "confidence": 0.85,
                "validation_status": "ai_draft_needs_review",
            },
        })

    edges = []
    for idx, (src, dst, rel, polarity) in enumerate(tpl["edges"], start=1):
        G.add_edge(src, dst, relation=rel, polarity=polarity)
        edges.append({
            "id": f"e{idx}-{src}-{dst}",
            "source": src,
            "target": dst,
            "label": f"{rel} ({polarity})",
            "animated": polarity == "+",
            "data": {"polarity": polarity, "relation": rel},
        })

    # Compute real NetworkX graph centrality to highlight leverage points
    deg_cent = nx.degree_centrality(G)
    bet_cent = nx.betweenness_centrality(G)
    leverage_nodes = sorted(
        [
            {
                "id": nid,
                "label": G.nodes[nid]["label"],
                "category": G.nodes[nid]["category"],
                "degree_centrality": round(float(deg_cent[nid]), 3),
                "betweenness_centrality": round(float(bet_cent[nid]), 3),
            }
            for nid in G.nodes
        ],
        key=lambda x: (x["degree_centrality"] + x["betweenness_centrality"]),
        reverse=True,
    )

    return {
        "title": title,
        "domain": key,
        "map_type": map_type.upper(),
        "nodes": nodes,
        "edges": edges,
        "graph_metrics": {
            "node_count": G.number_of_nodes(),
            "edge_count": G.number_of_edges(),
            "top_leverage_points": leverage_nodes[:3],
            "method": "NetworkX Directed Graph Centrality",
        },
    }
