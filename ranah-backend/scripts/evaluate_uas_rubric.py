"""
RANAH — UAS Rubric Automated Evaluation Suite
Tests all 6 mandatory testing categories from RUBRIK PENILAIAN UAS:
  1. Basic Information Query
  2. Contextual Question
  3. Multi-turn Conversation
  4. Ambiguous Question
  5. Out-of-Domain Question
  6. Knowledge Limitation
Plus:
  7. Live Document Learning Test (upload new document -> verify Hybrid RAG learns & cites it)
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.services.runtime import runtime


async def main() -> None:
    runtime.initialize()
    orch = runtime.orchestrator
    assert orch is not None and runtime.rag_engine is not None

    cases = [
        (
            "1. Basic Information Query",
            "Jelaskan potensi PLTS komunal dan akar masalah implementasinya di desa terpencil",
            [],
            lambda r: r["classification"]["intent"] == "basic_info" and len(r["citations"]) > 0,
        ),
        (
            "2. Contextual Question",
            "Simulasikan skenario jika kita menambah PLTS 40 kW dan pengelolaan sampah 30% di desa pesisir",
            [],
            lambda r: r["classification"]["intent"] == "envision_scenario"
            and r["visual_payload"] is not None
            and r["visual_payload"]["type"] == "scenario",
        ),
        (
            "3. Multi-turn Conversation",
            "Sekarang buatkan rancangan program dan Theory of Change dari masalah tersebut di Desa Bahari",
            [
                {"role": "user", "content": "Jelaskan persoalan pencemaran sampah plastik di desa pesisir"},
                {"role": "assistant", "content": "Sampah plastik pesisir mencemari sungai dan laut serta menurunkan kualitas air."},
            ],
            lambda r: r["classification"]["intent"] in {"design_program", "monitor_impact"}
            and r["visual_payload"] is not None
            and r["visual_payload"]["type"] == "program",
        ),
        (
            "4. Ambiguous Question",
            "Tolong bantu saya",
            [],
            lambda r: r["classification"]["intent"] == "ambiguous" and "klarifikasi" in r["reply"].lower(),
        ),
        (
            "5. Out-of-Domain Question",
            "Bagaimana resep cara membuat nasi goreng spesial yang enak?",
            [],
            lambda r: r["classification"]["intent"] == "out_of_domain" and "di luar domain" in r["reply"].lower(),
        ),
        (
            "6. Knowledge Limitation",
            "Berapa curah hujan aktual kemarin di Kecamatan Sukamaju tahun 2027?",
            [],
            lambda r: "keterbatasan pengetahuan" in r["reply"].lower() or "knowledge limitation" in r["reply"].lower(),
        ),
    ]

    report = []
    passed = 0
    for cat, prompt, hist, check in cases:
        res = await orch.handle_message(prompt, hist)
        ok = bool(check(res))
        if ok:
            passed += 1
        report.append({
            "category": cat,
            "prompt": prompt,
            "passed": ok,
            "dl_intent": res["classification"]["intent"],
            "dl_intent_conf": res["classification"]["intent_confidence"],
            "dl_domain": res["classification"]["domain"],
            "provider": res["provider"],
            "tools_executed": [t["tool"] for t in res["tool_calls"]],
            "citations_count": len(res["citations"]),
            "visual_type": res["visual_payload"]["type"] if res["visual_payload"] else None,
            "reply_preview": res["reply"][:220].replace("\n", " "),
        })

    # Test 7: Live Document Learning (AI learns from uploaded document)
    tmp_doc = ROOT / "storage" / "uploads" / "test_desa_merapi.txt"
    tmp_doc.write_text(
        "# Laporan Khusus Desa Lereng Merapi 2026\n\n"
        "Desa Lereng Merapi memiliki potensi mikrohidro 45 kW dari Sungai Kali Kuning "
        "dan program konservasi bambu petung seluas 18 hektar untuk menjaga mata air Umbul Lanang.",
        encoding="utf-8",
    )
    runtime.rag_engine.ingest_file(tmp_doc, doc_id="test-merapi", source_type="uploaded")
    learn_res = await orch.handle_message("Apa potensi energi dan konservasi di Desa Lereng Merapi?", [])
    learn_ok = any("test_desa_merapi.txt" in c["filename"] for c in learn_res["citations"]) and "mikrohidro" in learn_res["reply"].lower()
    if learn_ok:
        passed += 1
    report.append({
        "category": "7. Live Document Learning (RAG Ingestion)",
        "prompt": "Apa potensi energi dan konservasi di Desa Lereng Merapi?",
        "passed": learn_ok,
        "citations": [c["filename"] for c in learn_res["citations"]],
        "reply_preview": learn_res["reply"][:220].replace("\n", " "),
    })
    # Cleanup test doc from index
    runtime.rag_engine.delete_document("test_desa_merapi.txt")
    tmp_doc.unlink(missing_ok=True)

    summary = {"passed": passed, "total": len(report), "results": report}
    out_path = ROOT / "storage" / "uas_evaluation_report.json"
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    if passed < len(report):
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
