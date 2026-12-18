"""
Mesin panen pengetahuan & web scraper RANAH.
Tugasnya ngumpulin paper ilmiah & buku (via OpenAlex API), artikel referensi lingkungan
(ID & EN), dan scraping artikel web publik pakai BeautifulSoup4.
Semua hasilnya langsung disimpan ke MySQL (knowledge_documents.content_text) sekaligus
diindeks ke Hybrid RAG biar RANAH makin pintar dan sitasinya kredibel.
"""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import Any

import httpx
from bs4 import BeautifulSoup
from sqlalchemy.orm import Session

from app.ai.rag.hybrid_rag import HybridRAGEngine
from app.config import settings
from app.database.models import KnowledgeDocument

USER_AGENT = "RANAH-Environmental-Intelligence-Bot/1.0 (Academic Research; mailto:research@ranah.local)"

OPENALEX_TOPICS = [
    {
        "topic": "climate_ipcc_wmo",
        "org_hint": "IPCC / WMO / Peer-Reviewed Literature",
        "query": "IPCC climate change global warming greenhouse gas emissions impacts",
        "per_page": 12,
    },
    {
        "topic": "regenerative_agriculture_fao",
        "org_hint": "FAO / Peer-Reviewed Literature",
        "query": "regenerative agriculture soil organic carbon biochar sustainable farming",
        "per_page": 12,
    },
    {
        "topic": "biodiversity_iucn_ipbes",
        "org_hint": "IUCN / IPBES / Peer-Reviewed Literature",
        "query": "biodiversity conservation IPBES IUCN threatened species forest loss",
        "per_page": 12,
    },
    {
        "topic": "mangrove_agroforestry_cifor",
        "org_hint": "CIFOR-ICRAF / Wetlands International",
        "query": "mangrove restoration Indonesia blue carbon agroforestry social forestry",
        "per_page": 12,
    },
    {
        "topic": "indonesia_flood_watershed_bnpb",
        "org_hint": "BMKG / BNPB / Watershed Research",
        "query": "flood mitigation Indonesia watershed Citarum Bandung sponge city nature based solutions",
        "per_page": 12,
    },
    {
        "topic": "indonesia_peatland_brgm",
        "org_hint": "BRGM / Peatland Conservation Research",
        "query": "peatland restoration Indonesia rewetting canal blocking wildfire haze",
        "per_page": 12,
    },
    {
        "topic": "rural_renewable_energy_iesr",
        "org_hint": "KESDM / IESR / Rural Energy Research",
        "query": "rural solar microgrid PLTS Indonesia microhydro biogas energy transition",
        "per_page": 12,
    },
    {
        "topic": "waste_air_esg_who_klhk",
        "org_hint": "KLHK / WHO / OJK Sustainability Research",
        "query": "circular economy waste management Indonesia PM2.5 air pollution carbon credit ESG",
        "per_page": 12,
    },
    {
        "topic": "marine_coral_blue_economy",
        "org_hint": "Marine Conservation / Blue Economy Literature",
        "query": "coral reef bleaching Indonesia marine protected area microplastics ocean conservation",
        "per_page": 10,
    },
    {
        "topic": "water_sanitation_drought_resilience",
        "org_hint": "Water Security / Climate Adaptation Literature",
        "query": "rural water security rainwater harvesting drought adaptation sanitation Indonesia",
        "per_page": 10,
    },
    {
        "topic": "environmental_governance_justice",
        "org_hint": "Environmental Governance & Policy Literature",
        "query": "environmental justice indigenous forest governance Indonesia ecotourism green finance",
        "per_page": 10,
    },
    {
        "topic": "academic_books_sustainability",
        "org_hint": "Academic Books / Climate & Systems Thinking",
        "query": "systems thinking sustainable development climate adaptation environmental policy book",
        "per_page": 10,
    },
]

WIKIPEDIA_ARTICLES = [
    ("id", "Perubahan_iklim", "climate_ipcc_wmo", "Wikipedia ID (Referensi Iklim)"),
    ("id", "Pemanasan_global", "climate_ipcc_wmo", "Wikipedia ID (Referensi Iklim)"),
    ("id", "Panel_Antarpemerintah_tentang_Perubahan_Iklim", "climate_ipcc_wmo", "IPCC / Wikipedia ID"),
    ("id", "Efek_rumah_kaca", "climate_ipcc_wmo", "Wikipedia ID (Referensi Iklim)"),
    ("id", "Jejak_karbon", "climate_ipcc_wmo", "Wikipedia ID (Referensi Iklim)"),
    ("id", "Pertanian_berkelanjutan", "regenerative_agriculture_fao", "FAO / Wikipedia ID"),
    ("id", "Permakultur", "regenerative_agriculture_fao", "Wikipedia ID (Pertanian Ekologis)"),
    ("id", "Kompos", "regenerative_agriculture_fao", "Wikipedia ID (Pengelolaan Organik)"),
    ("id", "Keanekaragaman_hayati", "biodiversity_iucn_ipbes", "IUCN / IPBES / Wikipedia ID"),
    ("id", "Deforestasi", "biodiversity_iucn_ipbes", "KLHK / GFW / Wikipedia ID"),
    ("id", "Hutan_bakau", "mangrove_agroforestry_cifor", "Wetlands / Wikipedia ID"),
    ("id", "Wanatani", "mangrove_agroforestry_cifor", "CIFOR-ICRAF / Wikipedia ID"),
    ("id", "Lahan_gambut", "indonesia_peatland_brgm", "BRGM / Wikipedia ID"),
    ("id", "Daerah_aliran_sungai", "indonesia_flood_watershed_bnpb", "BNPB / DAS / Wikipedia ID"),
    ("id", "El_Niño", "indonesia_flood_watershed_bnpb", "BMKG / WMO / Wikipedia ID"),
    ("id", "La_Niña", "indonesia_flood_watershed_bnpb", "BMKG / WMO / Wikipedia ID"),
    ("id", "Biopori", "indonesia_flood_watershed_bnpb", "Wikipedia ID (Konservasi Air)"),
    ("id", "Energi_terbarukan", "rural_renewable_energy_iesr", "KESDM / IESR / Wikipedia ID"),
    ("id", "Pembangkit_listrik_tenaga_surya", "rural_renewable_energy_iesr", "KESDM / IESR / Wikipedia ID"),
    ("id", "Biogas", "rural_renewable_energy_iesr", "KESDM / Wikipedia ID"),
    ("id", "Ekonomi_sirkular", "waste_air_esg_who_klhk", "KLHK / Wikipedia ID"),
    ("id", "Pencemaran_udara", "waste_air_esg_who_klhk", "WHO / KLHK / Wikipedia ID"),
    ("id", "Mikroplastik", "marine_coral_blue_economy", "UNEP / Wikipedia ID"),
    ("id", "Terumbu_karang", "marine_coral_blue_economy", "Coral Triangle / Wikipedia ID"),
    ("id", "Tujuan_Pembangunan_Berkelanjutan", "waste_air_esg_who_klhk", "PBB SDGs / Wikipedia ID"),
    ("id", "Ekowisata", "environmental_governance_justice", "Wikipedia ID (Ekowisata)"),
    ("id", "Analisis_mengenai_dampak_lingkungan", "environmental_governance_justice", "KLHK / AMDAL / Wikipedia ID"),
    ("en", "Regenerative_agriculture", "regenerative_agriculture_fao", "Academic Reference / Wikipedia EN"),
    ("en", "Intergovernmental_Science-Policy_Platform_on_Biodiversity_and_Ecosystem_Services", "biodiversity_iucn_ipbes", "IPBES / Wikipedia EN"),
    ("en", "Nature-based_solutions", "indonesia_flood_watershed_bnpb", "IUCN / UNEP / Wikipedia EN"),
    ("en", "Blue_carbon", "mangrove_agroforestry_cifor", "Blue Carbon Initiative / Wikipedia EN"),
    ("en", "Biochar", "regenerative_agriculture_fao", "Soil Carbon / Wikipedia EN"),
]


def _reconstruct_abstract(inv_index: dict[str, list[int]] | None) -> str:
    if not inv_index:
        return ""
    pos_map: dict[int, str] = {}
    for word, positions in inv_index.items():
        for pos in positions:
            pos_map[pos] = word
    return " ".join(pos_map[i] for i in sorted(pos_map.keys()))


def _slugify(text: str, max_len: int = 58) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return slug[:max_len] or "document"


def _save_document_to_db_and_rag(
    db: Session,
    rag: HybridRAGEngine,
    project_id: str,
    filename: str,
    title: str,
    content: str,
    topic: str,
    source_type: str,
    source_org: str,
    source_url: str = "",
    publication_year: str = "",
    authors: str = "",
) -> bool:
    """Persist markdown file, store full content_text in MySQL, and index in Hybrid RAG."""
    harvest_dir = settings.storage_dir / "harvested_knowledge"
    harvest_dir.mkdir(parents=True, exist_ok=True)
    file_path = harvest_dir / filename
    file_path.write_text(content, encoding="utf-8")

    existing = db.query(KnowledgeDocument).filter(KnowledgeDocument.filename == filename).first()
    doc_id = existing.id if existing else str(uuid.uuid4())

    ingest = rag.ingest_file(file_path, doc_id=doc_id, source_type=source_type)

    if existing:
        existing.title = title[:295]
        existing.source_type = source_type
        existing.source_org = source_org[:195]
        existing.source_url = source_url[:495]
        existing.publication_year = str(publication_year)[:18]
        existing.authors = authors[:295]
        existing.chunk_count = ingest["chunk_count"]
        existing.char_count = len(content)
        existing.topic = topic[:95]
        existing.file_path = str(file_path)
        existing.content_text = content
    else:
        db.add(
            KnowledgeDocument(
                id=doc_id,
                project_id=project_id,
                filename=filename,
                title=title[:295],
                source_type=source_type,
                source_org=source_org[:195],
                source_url=source_url[:495],
                publication_year=str(publication_year)[:18],
                authors=authors[:295],
                file_ext=".md",
                chunk_count=ingest["chunk_count"],
                char_count=len(content),
                topic=topic[:95],
                file_path=str(file_path),
                content_text=content,
            )
        )
    db.commit()
    return existing is None


def harvest_openalex_papers(
    db: Session, rag: HybridRAGEngine, project_id: str, per_topic: int = 5
) -> dict[str, Any]:
    """Harvest peer-reviewed scientific papers and books via OpenAlex official API."""
    added = 0
    updated = 0
    errors: list[str] = []

    with httpx.Client(timeout=20.0, headers={"User-Agent": USER_AGENT}) as client:
        for cfg in OPENALEX_TOPICS:
            try:
                resp = client.get(
                    "https://api.openalex.org/works",
                    params={
                        "search": cfg["query"],
                        "filter": "has_abstract:true,from_publication_date:2018-01-01",
                        "sort": "cited_by_count:desc",
                        "per-page": min(per_topic, cfg["per_page"]),
                    },
                )
                resp.raise_for_status()
                works = resp.json().get("results", [])
            except Exception as exc:
                errors.append(f"OpenAlex({cfg['topic']}): {str(exc)[:120]}")
                continue

            for w in works:
                title = (w.get("display_name") or w.get("title") or "").strip()
                abstract = _reconstruct_abstract(w.get("abstract_inverted_index"))
                if not title or len(abstract) < 120:
                    continue

                year = str(w.get("publication_year") or "")
                work_type = w.get("type") or "article"
                cited = w.get("cited_by_count", 0)
                doi = w.get("doi") or w.get("id") or ""
                venue = (
                    ((w.get("primary_location") or {}).get("source") or {}).get("display_name")
                    or cfg["org_hint"]
                )
                author_list = [
                    (a.get("author") or {}).get("display_name", "")
                    for a in (w.get("authorships") or [])[:5]
                ]
                authors_str = ", ".join(a for a in author_list if a) or "Various Authors"
                concepts = [c.get("display_name", "") for c in (w.get("concepts") or [])[:6] if c.get("display_name")]

                md = (
                    f"# {title}\n\n"
                    f"**Jenis Publikasi**: {work_type.title()} (Peer-Reviewed / OpenAlex)  \n"
                    f"**Penulis**: {authors_str}  \n"
                    f"**Tahun**: {year} | **Sitasi**: {cited}  \n"
                    f"**Penerbit / Jurnal**: {venue}  \n"
                    f"**Tautan / DOI**: {doi}  \n"
                    f"**Kata Kunci**: {', '.join(concepts)}\n\n"
                    f"## Abstrak & Ringkasan Ilmiah\n\n{abstract}\n"
                )
                prefix = "book" if "book" in work_type.lower() else "paper"
                fname = f"{prefix}_{cfg['topic']}_{_slugify(title, 42)}_{year}.md"
                is_new = _save_document_to_db_and_rag(
                    db=db,
                    rag=rag,
                    project_id=project_id,
                    filename=fname,
                    title=title,
                    content=md,
                    topic=cfg["topic"],
                    source_type=f"harvested_{prefix}",
                    source_org=venue,
                    source_url=doi,
                    publication_year=year,
                    authors=authors_str,
                )
                if is_new:
                    added += 1
                else:
                    updated += 1

    return {"added": added, "updated": updated, "errors": errors}


def harvest_wikipedia_articles(db: Session, rag: HybridRAGEngine, project_id: str) -> dict[str, Any]:
    """Harvest structured Indonesian & English environmental reference articles via Wikipedia API."""
    added = 0
    updated = 0
    errors: list[str] = []

    with httpx.Client(timeout=18.0, headers={"User-Agent": USER_AGENT}) as client:
        for lang, page_slug, topic, org_label in WIKIPEDIA_ARTICLES:
            try:
                api_url = f"https://{lang}.wikipedia.org/w/api.php"
                resp = client.get(
                    api_url,
                    params={
                        "action": "query",
                        "prop": "extracts",
                        "explaintext": "1",
                        "exintro": "0",
                        "redirects": "1",
                        "titles": page_slug.replace("_", " "),
                        "format": "json",
                    },
                )
                resp.raise_for_status()
                pages = resp.json().get("query", {}).get("pages", {})
                page_data = next(iter(pages.values()), {})
                title = page_data.get("title") or page_slug.replace("_", " ")
                extract = (page_data.get("extract") or "").strip()
                if len(extract) < 200:
                    continue

                # Trim very long articles to cleanest first ~8,500 chars so RAG stays crisp
                extract = extract[:8500]
                page_url = f"https://{lang}.wikipedia.org/wiki/{page_slug}"
                md = (
                    f"# {title}\n\n"
                    f"**Sumber**: {org_label}  \n"
                    f"**URL**: {page_url}  \n"
                    f"**Domain**: {topic}\n\n"
                    f"{extract}\n"
                )
                fname = f"article_{lang}_{_slugify(title, 48)}.md"
                is_new = _save_document_to_db_and_rag(
                    db=db,
                    rag=rag,
                    project_id=project_id,
                    filename=fname,
                    title=title,
                    content=md,
                    topic=topic,
                    source_type="harvested_article",
                    source_org=org_label,
                    source_url=page_url,
                    publication_year="2026",
                    authors=org_label,
                )
                if is_new:
                    added += 1
                else:
                    updated += 1
            except Exception as exc:
                errors.append(f"Wiki({lang}:{page_slug}): {str(exc)[:100]}")

    return {"added": added, "updated": updated, "errors": errors}


def scrape_web_article(
    db: Session,
    rag: HybridRAGEngine,
    project_id: str,
    url: str,
    topic: str = "scraped_web",
    source_org: str = "Web Reference",
) -> dict[str, Any]:
    """Polite HTML web scraper (BeautifulSoup) to ingest any public environmental article into MySQL + RAG."""
    with httpx.Client(timeout=20.0, follow_redirects=True, headers={"User-Agent": USER_AGENT}) as client:
        resp = client.get(url)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")

    for tag in soup(["script", "style", "nav", "footer", "header", "aside", "noscript"]):
        tag.decompose()

    title = (soup.title.string.strip() if soup.title and soup.title.string else url)[:240]
    paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all(["h1", "h2", "h3", "p", "li"])]
    clean_paras = [p for p in paragraphs if len(p) >= 35]
    body = "\n\n".join(clean_paras)[:14000]
    if len(body) < 120:
        raise ValueError("Konten teks dari URL terlalu sedikit atau membutuhkan JavaScript.")

    md = f"# {title}\n\n**Sumber**: {source_org}  \n**URL**: {url}\n\n{body}\n"
    fname = f"web_{_slugify(title, 48)}.md"
    _save_document_to_db_and_rag(
        db=db,
        rag=rag,
        project_id=project_id,
        filename=fname,
        title=title,
        content=md,
        topic=topic,
        source_type="scraped_web",
        source_org=source_org,
        source_url=url,
        publication_year="2026",
        authors=source_org,
    )
    return {"filename": fname, "title": title, "chars": len(md), "url": url}


def run_full_harvest(db: Session, rag: HybridRAGEngine, project_id: str, per_topic: int = 5) -> dict[str, Any]:
    papers_res = harvest_openalex_papers(db, rag, project_id, per_topic=per_topic)
    wiki_res = harvest_wikipedia_articles(db, rag, project_id)
    total_docs = db.query(KnowledgeDocument).count()
    return {
        "openalex_papers_and_books": papers_res,
        "reference_articles": wiki_res,
        "total_documents_in_mysql": total_docs,
        "total_rag_chunks_indexed": len(rag.chunks),
    }
