"""
Jembatan dari percakapan biasa menjadi Project Workspace + Generator Dokumen (TOR, Proposal, Laporan).
Jadi hasil obrolan, peta DPSIR, simulasi skenario, dan Theory of Change gak cuma lewat di chat,
tapi langsung terbungkus rapi dalam satu proyek siap pakai dan siap cetak PDF.
"""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any

PLACEHOLDER_DOMAINS = {"general_methodology", "none_out_of_domain", "general"}

DOMAIN_LABELS = {
    "renewable_energy": "Energi terbarukan & listrik desa",
    "water_watershed": "Konservasi DAS, air bersih & banjir",
    "waste_circular": "Pengelolaan sampah & ekonomi sirkular",
    "climate_adaptation": "Adaptasi perubahan iklim",
    "forest_biodiversity": "Konservasi hutan & keanekaragaman hayati",
    "sustainable_agriculture": "Pertanian berkelanjutan & ketahanan pangan",
    "governance_livelihood": "Tata kelola & mata pencaharian",
    "environmental_governance": "Tata kelola & keadilan lingkungan",
}


def build_session_from_messages(
    title: str,
    messages: list[dict[str, Any]],
    location_hint: str,
) -> dict[str, Any]:
    """messages: [{role, content, metadata(dict)}] in chronological order."""
    user_msgs = [m for m in messages if m["role"] == "user"]
    goal = user_msgs[0]["content"] if user_msgs else title

    artifacts: dict[str, Any] = {}
    sources: list[str] = []
    domain: str | None = None
    detected_loc: str | None = None

    for m in messages:
        if m["role"] != "assistant":
            continue
        meta = m.get("metadata") or {}
        vp = meta.get("visual_payload")
        if vp and vp.get("type"):
            artifacts[vp["type"]] = vp.get("data")
        cs = meta.get("context_sufficiency") or {}
        if cs.get("location") and cs.get("location") != "Wilayah Sasaran":
            detected_loc = str(cs["location"])
        cls = meta.get("classification") or {}
        dom = cls.get("domain")
        if dom and dom not in PLACEHOLDER_DOMAINS:
            domain = dom
        for c in meta.get("citations") or []:
            fn = c.get("filename")
            if fn and fn not in sources:
                sources.append(fn)

    final_location = detected_loc or location_hint

    known: list[str] = [f"Tujuan pengguna: {goal[:160]}"]
    if final_location:
        known.append(f"Lokasi / ruang lingkup: {final_location}")
    if domain:
        known.append(f"Isu utama: {DOMAIN_LABELS.get(domain, domain)}")
    if sources:
        known.append(f"{len(sources)} sumber referensi digunakan")

    missing: list[str] = []
    if "systems_map" not in artifacts:
        missing.append("Peta akar masalah belum disusun")
    if "scenario" not in artifacts:
        missing.append("Skenario masa depan & simulasi intervensi belum dijalankan")
    if "program" not in artifacts:
        missing.append("Rancangan program (Theory of Change & KPI) belum dibuat")
    if not sources:
        missing.append("Belum ada dokumen / bukti pendukung dari Perpustakaan")

    return {
        "goal": goal,
        "location": final_location,
        "domain": domain,
        "domain_label": DOMAIN_LABELS.get(domain or "", "Lingkungan & pembangunan"),
        "known": known,
        "missing": missing,
        "sources": sources,
        "artifacts": artifacts,
        "message_count": len(messages),
        "saved_at": datetime.now().strftime("%d %B %Y %H:%M"),
    }


def _bullets(items: list[str]) -> str:
    return "\n".join(f"- {i}" for i in items) if items else "- (belum tersedia)"


def generate_document(doc_type: str, title: str, session: dict[str, Any]) -> str:
    art = session.get("artifacts", {})
    prog = art.get("program") or {}
    toc = prog.get("theory_of_change") or {}
    kpis = prog.get("kpis") or []
    smap = art.get("systems_map") or {}
    scen = art.get("scenario") or {}

    header = (
        f"# {title}\n\n"
        f"**Lokasi / ruang lingkup:** {session.get('location') or '-'}  \n"
        f"**Isu:** {session.get('domain_label')}  \n"
        f"**Disusun dengan RANAH AI:** {session.get('saved_at')}\n\n"
        "> Dokumen ini adalah draf awal. Seluruh angka target, baseline, dan proyeksi bersifat "
        "ilustratif dan perlu divalidasi dengan data lapangan serta pemangku kepentingan.\n\n"
    )

    problem_section = ""
    if smap:
        nodes = [n.get("data", {}).get("label", "") for n in smap.get("nodes", [])]
        levers = [
            f"{lp['label']} ({lp['category']})"
            for lp in (smap.get("graph_metrics", {}).get("top_leverage_points") or [])
        ]
        problem_section = (
            f"## Analisis Masalah ({smap.get('map_type', 'DPSIR')})\n\n"
            f"{smap.get('title', '')}\n\n**Faktor dalam peta:**\n{_bullets(nodes)}\n\n"
            f"**Titik ungkit prioritas:**\n{_bullets(levers)}\n\n"
        )

    scenario_section = ""
    if scen:
        dl = scen.get("dl_prediction") or {}
        fcm = scen.get("fcm") or {}
        cmp_ = fcm.get("final_year_comparison") or {}
        radar = [
            f"{r.get('emerging_issue')} (horizon {r.get('time_horizon')}, keyakinan {int(r.get('confidence', 0) * 100)}%)"
            for r in fcm.get("emerging_issue_radar", [])
        ]
        base = (dl.get("baseline") or {}).get("environmental_risk_score")
        after = (dl.get("after_intervention") or {}).get("environmental_risk_score")
        scenario_section = (
            "## Skenario & Risiko Turunan\n\n"
            f"- Estimasi skor risiko baseline: **{base}**, setelah intervensi: **{after}** (berdasarkan data simulasi).\n"
            f"- Proyeksi 5 tahun: BAU {cmp_.get('bau_risk')}, Intervensi {cmp_.get('intervention_risk')}, "
            f"Guncangan iklim {cmp_.get('adverse_risk')}.\n"
            f"- Catatan ketidakpastian: {fcm.get('uncertainty_note', '-')}\n\n"
            f"**Emerging Issue Radar (potensi, bukan kepastian):**\n{_bullets(radar)}\n\n"
        )

    toc_section = ""
    if toc:
        toc_section = (
            "## Theory of Change\n\n"
            f"**Tujuan:** {prog.get('goal', '-')}\n\n"
            f"**Input**\n{_bullets(toc.get('inputs', []))}\n\n"
            f"**Aktivitas**\n{_bullets(toc.get('activities', []))}\n\n"
            f"**Output**\n{_bullets(toc.get('outputs', []))}\n\n"
            f"**Outcome**\n{_bullets(toc.get('outcomes', []))}\n\n"
            f"**Dampak (Impact)**\n{_bullets(toc.get('impact', []))}\n\n"
        )

    kpi_section = ""
    if kpis:
        rows = "\n".join(
            f"| {k['level']} | {k['indicator']} | {k['baseline']} | {k['target']} |" for k in kpis
        )
        kpi_section = (
            "## Indikator & Monitoring\n\n"
            "| Level | Indikator | Baseline | Target |\n|---|---|---|---|\n"
            f"{rows}\n\n"
        )

    sources_section = f"## Sumber Referensi\n\n{_bullets(session.get('sources', []))}\n"
    missing_section = (
        "## Informasi yang Masih Perlu Dilengkapi\n\n" f"{_bullets(session.get('missing', []))}\n\n"
    )

    if doc_type == "tor":
        body = (
            "## Latar Belakang\n\n"
            f"{session.get('goal')}\n\n"
            "## Maksud dan Tujuan\n\n"
            f"{prog.get('goal') or 'Memahami persoalan, menyusun intervensi berbasis bukti, dan merencanakan pelaksanaan.'}\n\n"
            "## Ruang Lingkup Kegiatan\n\n"
            f"{_bullets(toc.get('activities', []))}\n\n"
            "## Keluaran yang Diharapkan\n\n"
            f"{_bullets(toc.get('outputs', []))}\n\n"
            f"{kpi_section}{missing_section}{sources_section}"
        )
    elif doc_type == "proposal":
        body = (
            "## Ringkasan Eksekutif\n\n"
            f"{prog.get('problem_statement') or session.get('goal')}\n\n"
            f"{problem_section}{toc_section}{kpi_section}"
            f"## Strategi Keberlanjutan & Exit Strategy\n\n{prog.get('exit_strategy', '(belum disusun)')}\n\n"
            f"{missing_section}{sources_section}"
        )
    else:  # laporan analisis
        body = (
            "## Ringkasan Pemahaman\n\n"
            f"**Sudah diketahui:**\n{_bullets(session.get('known', []))}\n\n"
            f"{problem_section}{scenario_section}"
            f"{toc_section}{kpi_section}{missing_section}{sources_section}"
        )

    return header + body
