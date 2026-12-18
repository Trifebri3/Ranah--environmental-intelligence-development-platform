/**
 * Generator Laporan Editorial A4 PDF bergaya Annual Report dengan identitas visual RANAH
 * (Deep Forest #354F3D, Warm Ivory #F8F7F2, Soft Sage #E7EDE5, Warm Sand #D8B98A).
 * Membuka jendela cetak bersih tanpa sidebar/maskot sehingga hasil Save as PDF rapi seperti majalah riset.
 */

export interface RanahReportInput {
  docType?: 'laporan' | 'proposal' | 'tor';
  title: string;
  status?: string;
  location?: string;
  domainLabel?: string;
  savedAt?: string;
  goal?: string;
  known?: string[];
  sources?: string[];
  systemsMap?: any;
  scenario?: any;
  program?: any;
}

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openRanahEditorialPrint(data: RanahReportInput): void {
  const docBadge =
    data.docType === 'tor'
      ? 'TERMS OF REFERENCE (TOR)'
      : data.docType === 'proposal'
        ? 'PROGRAM PROPOSAL'
        : 'IMPACT & ANALYSIS REPORT';
  const bigTitleTop =
    data.docType === 'tor' ? 'Kerangka' : data.docType === 'proposal' ? 'Proposal' : 'Impact';
  const bigTitleBottom =
    data.docType === 'tor' ? 'Acuan Kerja' : data.docType === 'proposal' ? 'Program' : 'Report';

  const year = new Date().getFullYear();
  const dl = data.scenario?.dl_prediction;
  const fcm = data.scenario?.fcm;
  const smap = data.systemsMap;
  const prog = data.program;
  const toc = prog?.theory_of_change || {};
  const kpis = prog?.kpis || [];

  const nodes = smap?.nodes || [];
  const topNodes = nodes.filter((n: any) => !String(n?.data?.category || '').toLowerCase().includes('resp') && !String(n?.data?.category || '').toLowerCase().includes('interv'));
  const respNodes = nodes.filter((n: any) => String(n?.data?.category || '').toLowerCase().includes('resp') || String(n?.data?.category || '').toLowerCase().includes('interv'));
  const leverage = smap?.graph_metrics?.top_leverage_points || [];
  const cmp = fcm?.final_year_comparison;
  const radar = fcm?.emerging_issue_radar || [];

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>${esc(data.title)} — RANAH Editorial Report</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { margin: 0; font-family: 'Inter', -apple-system, sans-serif; color: #223026; background: #EAE6DC; }
  .toolbar { position: sticky; top: 0; z-index: 50; background: #223026; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .toolbar button { background: #D8B98A; color: #223026; border: 0; padding: 9px 18px; border-radius: 999px; font-weight: 700; font-size: 13px; cursor: pointer; }
  .toolbar .sub { font-size: 12px; color: #D3DDD5; }
  .page { width: 210mm; min-height: 297mm; margin: 16px auto; background: #FFFFFF; position: relative; overflow: hidden; box-shadow: 0 12px 32px rgba(34,48,38,0.14); page-break-after: always; display: flex; flex-direction: column; }
  .page:last-child { page-break-after: auto; }
  h1, h2, h3, .heading { font-family: 'Plus Jakarta Sans', sans-serif; margin: 0; }

  /* Cover Page */
  .cover { background: #F8F7F2; justify-content: space-between; padding: 18mm 18mm 16mm; }
  .cover-wave-top { position: absolute; top: 0; right: 0; width: 140mm; opacity: 0.55; pointer-events: none; }
  .cover-wave-bot { position: absolute; bottom: 0; left: 0; width: 210mm; opacity: 0.45; pointer-events: none; }
  .brand-row { display: flex; justify-content: space-between; align-items: center; position: relative; z-index: 2; }
  .brand-pill { display: inline-flex; align-items: center; gap: 10px; }
  .brand-mark { width: 34px; height: 34px; border-radius: 10px; background: #354F3D; color: #F8F7F2; display: flex; align-items: center; justify-content: center; font-weight: 800; font-family: 'Plus Jakarta Sans', sans-serif; font-size: 16px; }
  .cover-hero { position: relative; z-index: 2; margin-top: 18mm; }
  .cover-num { font-size: 14px; font-weight: 700; color: #79947B; letter-spacing: 0.14em; text-transform: uppercase; margin-bottom: 6px; }
  .cover-big { font-size: 76px; line-height: 0.94; font-weight: 800; color: #354F3D; letter-spacing: -0.04em; }
  .cover-sub { margin-top: 14px; font-size: 13px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #9A6F2E; }
  .cover-card { margin-top: 14mm; background: #FFFFFF; border: 1px solid #E5DFD2; border-left: 5px solid #354F3D; border-radius: 14px; padding: 18px 22px; max-width: 155mm; }
  .cover-proj-title { font-size: 20px; font-weight: 800; color: #223026; line-height: 1.3; }
  .cover-meta-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; font-size: 11px; }
  .chip { background: #E7EDE5; color: #354F3D; padding: 4px 10px; border-radius: 999px; font-weight: 600; }
  .chip.sand { background: #F5EBD8; color: #6B4E23; }
  .cover-footer { position: relative; z-index: 2; border-top: 1px solid #DCD5C7; padding-top: 12px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; color: #5A6A5F; }

  /* Inner Editorial Spreads */
  .inner { padding: 15mm 16mm 14mm; gap: 14px; }
  .page-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E9E3D8; padding-bottom: 8px; font-size: 10px; color: #6E7C72; text-transform: uppercase; letter-spacing: 0.1em; font-weight: 700; }
  .split { display: grid; grid-template-columns: 0.92fr 1.08fr; gap: 16px; flex: 1; }
  .dark-panel { background: #354F3D; color: #F8F7F2; border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 14px; }
  .dark-panel h2 { font-size: 20px; color: #FFFFFF; line-height: 1.2; }
  .dark-panel p, .dark-panel li { font-size: 11.5px; line-height: 1.6; color: #DCE6DE; }
  .dark-panel ul { margin: 0; padding-left: 16px; display: flex; flex-direction: column; gap: 6px; }
  .dark-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #D8B98A; }

  .light-panel { display: flex; flex-direction: column; gap: 14px; }
  .big-year { font-size: 40px; font-weight: 800; color: #354F3D; line-height: 1; letter-spacing: -0.03em; }
  .kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .stat-box { background: #F8F7F2; border: 1px solid #E9E3D8; border-radius: 14px; padding: 13px 14px; }
  .stat-box.forest { background: #E7EDE5; border-color: #BDD0BE; }
  .stat-box.coral { background: #FBF1EF; border-color: #E7C4BE; }
  .stat-num { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 26px; font-weight: 800; color: #223026; line-height: 1.1; }
  .stat-lbl { font-size: 10.5px; color: #5A6A5F; font-weight: 600; margin-top: 4px; }

  .sec-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 10px; }
  .sec-kicker { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #79947B; }
  .sec-title { font-size: 22px; font-weight: 800; color: #223026; margin-top: 2px; }

  /* DPSIR / Problem Tree Editorial Flow */
  .flow-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .node-card { border-radius: 12px; padding: 11px 12px; border: 1px solid #E5DFD2; background: #F8F7F2; }
  .node-card.c0 { background: #EEF4F8; border-color: #C7D8E5; }
  .node-card.c1 { background: #FDF6E7; border-color: #E8D2A6; }
  .node-card.c2 { background: #FBF1EF; border-color: #E7C4BE; }
  .node-card.c3 { background: #F5EFF6; border-color: #D9C9DF; }
  .node-card.resp { background: #E7EDE5; border-color: #B4CCB7; }
  .node-cat { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #354F3D; margin-bottom: 5px; }
  .node-txt { font-size: 11px; font-weight: 600; color: #223026; line-height: 1.45; }
  .resp-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-top: 8px; }

  /* Bars & Tables */
  .bar-row { display: flex; align-items: center; gap: 10px; font-size: 11px; margin-bottom: 8px; }
  .bar-track { flex: 1; height: 10px; background: #EFECE4; border-radius: 999px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 999px; background: #354F3D; }
  .bar-fill.blue { background: #71899B; }
  .bar-fill.sand { background: #D8B98A; }
  .bar-fill.coral { background: #B96D61; }

  .radar-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .radar-card { border: 1px solid #E8D5B3; background: #FDF9F1; border-radius: 12px; padding: 12px; font-size: 11px; line-height: 1.45; }
  .radar-card .rtitle { font-weight: 800; color: #223026; font-size: 12px; margin-bottom: 4px; }

  .toc-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
  .toc-col { background: #F8F7F2; border: 1px solid #E5DFD2; border-radius: 12px; padding: 10px; }
  .toc-col h4 { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #354F3D; margin: 0 0 6px; border-bottom: 1px solid #E5DFD2; padding-bottom: 4px; }
  .toc-col ul { margin: 0; padding-left: 13px; font-size: 10px; line-height: 1.45; color: #223026; display: flex; flex-direction: column; gap: 4px; }

  table.ed-table { width: 100%; border-collapse: collapse; font-size: 11px; }
  table.ed-table th { background: #354F3D; color: #FFFFFF; text-align: left; padding: 8px 10px; font-weight: 700; font-size: 10.5px; }
  table.ed-table th:first-child { border-radius: 8px 0 0 0; }
  table.ed-table th:last-child { border-radius: 0 8px 0 0; }
  table.ed-table td { padding: 8px 10px; border-bottom: 1px solid #EBE6DA; vertical-align: top; }
  table.ed-table tr:nth-child(even) td { background: #FAF9F5; }

  .callout { background: #E7EDE5; border-left: 4px solid #354F3D; border-radius: 10px; padding: 12px 14px; font-size: 11.5px; line-height: 1.55; }
  .page-foot { margin-top: auto; padding-top: 8px; border-top: 1px solid #E9E3D8; display: flex; justify-content: space-between; font-size: 9.5px; color: #7A877D; }

  @media print {
    body { background: #FFFFFF; }
    .toolbar { display: none !important; }
    .page { margin: 0; box-shadow: none; width: 210mm; min-height: 297mm; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong style="font-family:'Plus Jakarta Sans',sans-serif;">RANAH Editorial Report Preview</strong>
      <div class="sub">Siap dicetak A4 / Save as PDF (aktifkan "Background graphics" di dialog Print)</div>
    </div>
    <button onclick="window.print()">Cetak / Simpan PDF A4</button>
  </div>

  <!-- PAGE 1: COVER -->
  <section class="page cover">
    <svg class="cover-wave-top" viewBox="0 0 400 220" fill="none">
      <path d="M40 0 C120 80, 240 40, 400 130" stroke="#D8B98A" stroke-width="1.5"/>
      <path d="M70 0 C150 95, 260 55, 400 150" stroke="#D8B98A" stroke-width="1.2"/>
      <path d="M100 0 C180 110, 280 70, 400 170" stroke="#79947B" stroke-width="1.2"/>
      <path d="M130 0 C210 125, 300 85, 400 190" stroke="#79947B" stroke-width="1"/>
    </svg>
    <svg class="cover-wave-bot" viewBox="0 0 600 160" fill="none">
      <path d="M0 120 C160 40, 340 150, 600 60" stroke="#D8B98A" stroke-width="1.5"/>
      <path d="M0 135 C180 55, 360 160, 600 80" stroke="#79947B" stroke-width="1.3"/>
      <path d="M0 150 C200 70, 380 170, 600 100" stroke="#354F3D" stroke-width="1"/>
    </svg>

    <div class="brand-row">
      <div class="brand-pill">
        <div class="brand-mark">R</div>
        <div>
          <div class="heading" style="font-size:16px;font-weight:800;color:#223026;">RANAH</div>
          <div style="font-size:10px;color:#6E7C72;letter-spacing:0.08em;text-transform:uppercase;">Environmental Intelligence</div>
        </div>
      </div>
      <div style="font-size:11px;font-weight:700;color:#354F3D;letter-spacing:0.1em;">${esc(docBadge)}</div>
    </div>

    <div class="cover-hero">
      <div class="cover-num">(01) · ${year} EDITION</div>
      <div class="cover-big heading">${esc(bigTitleTop)}<br/>${esc(bigTitleBottom)}</div>
      <div class="cover-sub">Understand Systems · Shape Futures · Create Impact</div>

      <div class="cover-card">
        <div style="font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#79947B;margin-bottom:6px;">
          Dokumen Proyek Terverifikasi RANAH
        </div>
        <div class="cover-proj-title heading">${esc(data.title)}</div>
        <div class="cover-meta-chips">
          ${data.location ? `<span class="chip">Lokasi: ${esc(data.location)}</span>` : ''}
          ${data.domainLabel ? `<span class="chip">${esc(data.domainLabel)}</span>` : ''}
          ${data.status ? `<span class="chip sand">Status: ${esc(data.status)}</span>` : ''}
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <div>
        <div style="font-weight:700;color:#223026;">RANAH Environmental Intelligence Platform</div>
        <div>https://ranah.myoin.id · Evidence-based &amp; Community-centered</div>
      </div>
      <div style="text-align:right;">
        <div style="font-weight:700;color:#223026;">Disusun Pada</div>
        <div>${esc(data.savedAt || new Date().toLocaleDateString('id-ID', { dateStyle: 'long' }))}</div>
      </div>
    </div>
  </section>

  <!-- PAGE 2: EXECUTIVE HIGHLIGHTS & CONTEXT -->
  <section class="page inner">
    <div class="page-top">
      <span>RANAH · ${esc(docBadge)}</span>
      <span>02 / Ringkasan Eksekutif</span>
    </div>

    <div class="split">
      <div class="dark-panel">
        <div>
          <div class="dark-label">Konteks &amp; Visi Proyek</div>
          <h2 class="heading" style="margin-top:6px;">${esc(data.title)}</h2>
        </div>
        <div>
          <div class="dark-label" style="margin-bottom:5px;">Tujuan Utama</div>
          <p style="margin:0;">${esc(prog?.goal || data.goal || 'Menyusun intervensi lingkungan berbasis bukti dan partisipasi masyarakat.')}</p>
        </div>
        ${data.known && data.known.length ? `
        <div>
          <div class="dark-label" style="margin-bottom:6px;">Temuan Awal RANAH</div>
          <ul>${data.known.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>
        </div>` : ''}
        ${data.sources && data.sources.length ? `
        <div style="margin-top:auto;border-top:1px solid rgba(255,255,255,0.18);padding-top:10px;">
          <div class="dark-label" style="margin-bottom:4px;">Basis Bukti (${data.sources.length} Sumber)</div>
          <p style="margin:0;font-size:10px;opacity:0.85;">${esc(data.sources.slice(0, 6).join(' · '))}</p>
        </div>` : ''}
      </div>

      <div class="light-panel">
        <div>
          <div class="sec-kicker">Ikhtisar Angka &amp; Keputusan</div>
          <div class="big-year heading">${year} Highlights</div>
        </div>

        ${dl ? `
        <div class="kpi-grid">
          <div class="stat-box coral">
            <div class="stat-num" style="color:#8A4439;">${esc(dl.baseline?.environmental_risk_score)}</div>
            <div class="stat-lbl">Skor Risiko Baseline (${esc(dl.baseline?.risk_level)})</div>
          </div>
          <div class="stat-box forest">
            <div class="stat-num" style="color:#354F3D;">${esc(dl.after_intervention?.environmental_risk_score)}</div>
            <div class="stat-lbl">Risiko Pasca Intervensi (-${esc(dl.risk_reduction)} poin)</div>
          </div>
          <div class="stat-box">
            <div class="stat-num" style="color:#2E4A5E;">+${esc(dl.sustainability_gain)}</div>
            <div class="stat-lbl">Peningkatan Indeks Keberlanjutan</div>
          </div>
          <div class="stat-box">
            <div class="stat-num">${kpis.length || 3} KPI</div>
            <div class="stat-lbl">Indikator Terukur (Output → Impact)</div>
          </div>
        </div>` : ''}

        ${fcm?.executive_summary ? `
        <div class="callout">
          <div style="font-weight:800;color:#354F3D;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">
            Interpretasi Simulasi Berbasis Data
          </div>
          ${esc(fcm.executive_summary)}
        </div>` : ''}

        ${fcm?.action_guidance && fcm.action_guidance.length ? `
        <div style="border:1px solid #E9E3D8;border-radius:12px;padding:12px 14px;">
          <div style="font-weight:800;color:#223026;font-size:11.5px;margin-bottom:6px;">Rekomendasi Tindakan Prioritas</div>
          <ol style="margin:0;padding-left:18px;font-size:11px;line-height:1.55;color:#3D4C41;display:flex;flex-direction:column;gap:5px;">
            ${fcm.action_guidance.map((a: string) => `<li>${esc(a)}</li>`).join('')}
          </ol>
        </div>` : ''}
      </div>
    </div>

    <div class="page-foot">
      <span>RANAH Environmental Intelligence · ${esc(data.title)}</span>
      <span>Halaman 2</span>
    </div>
  </section>

  <!-- PAGE 3: PROBLEM INTELLIGENCE & FUTURE SCENARIO -->
  <section class="page inner">
    <div class="page-top">
      <span>RANAH · Problem &amp; Future Intelligence</span>
      <span>03 / Peta Akar Masalah &amp; Skenario 5 Tahun</span>
    </div>

    ${smap ? `
    <div>
      <div class="sec-kicker">Tahap 02 · Problem Intelligence (${esc(smap.map_type || 'DPSIR')})</div>
      <h2 class="sec-title heading">${esc(smap.title || 'Pemetaan Akar Masalah')}</h2>
      <div class="flow-row" style="margin-top:10px;">
        ${topNodes.slice(0, 4).map((n: any, idx: number) => `
          <div class="node-card c${idx}">
            <div class="node-cat">${esc(n.data?.category)}</div>
            <div class="node-txt">${esc(n.data?.label)}</div>
          </div>
        `).join('')}
      </div>
      ${respNodes.length ? `
      <div class="resp-row">
        ${respNodes.map((n: any) => `
          <div class="node-card resp">
            <div class="node-cat">${esc(n.data?.category)} · Intervensi Kunci</div>
            <div class="node-txt">${esc(n.data?.label)}</div>
          </div>
        `).join('')}
      </div>` : ''}
    </div>` : ''}

    ${leverage.length ? `
    <div style="background:#F8F7F2;border:1px solid #E9E3D8;border-radius:12px;padding:12px 14px;">
      <div style="font-weight:800;font-size:11.5px;color:#354F3D;margin-bottom:8px;">Titik Ungkit Prioritas (NetworkX Graph Centrality)</div>
      ${leverage.slice(0, 3).map((lp: any) => `
        <div class="bar-row">
          <div style="width:220px;font-weight:600;color:#223026;">${esc(lp.label)}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.round((lp.degree_centrality || 0.5) * 100))}%"></div></div>
          <div style="width:52px;text-align:right;font-weight:700;color:#354F3D;">${esc(lp.degree_centrality)}</div>
        </div>
      `).join('')}
    </div>` : ''}

    ${cmp ? `
    <div>
      <div class="sec-kicker">Tahap 03 · Future Intelligence (Proyeksi 5 Tahun)</div>
      <h2 class="sec-title heading" style="font-size:18px;">${esc(fcm?.chart?.title || 'Perbandingan Skenario Risiko Tahun ke-5')}</h2>
      <div style="margin-top:8px;">
        <div class="bar-row">
          <div style="width:170px;font-weight:600;">Business as Usual (BAU)</div>
          <div class="bar-track"><div class="bar-fill blue" style="width:${Math.min(100, Math.round(cmp.bau_risk))}%"></div></div>
          <div style="width:55px;text-align:right;font-weight:700;">${esc(cmp.bau_risk)}</div>
        </div>
        <div class="bar-row">
          <div style="width:170px;font-weight:700;color:#354F3D;">Skenario Intervensi</div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.round(cmp.intervention_risk))}%"></div></div>
          <div style="width:55px;text-align:right;font-weight:800;color:#354F3D;">${esc(cmp.intervention_risk)}</div>
        </div>
        <div class="bar-row">
          <div style="width:170px;font-weight:600;color:#8A4439;">Guncangan Iklim Ekstrem</div>
          <div class="bar-track"><div class="bar-fill coral" style="width:${Math.min(100, Math.round(cmp.adverse_risk))}%"></div></div>
          <div style="width:55px;text-align:right;font-weight:700;color:#8A4439;">${esc(cmp.adverse_risk)}</div>
        </div>
      </div>
      ${fcm?.uncertainty_note ? `<div style="font-size:10px;color:#6E7C72;margin-top:4px;"><em>Catatan ketidakpastian: ${esc(fcm.uncertainty_note)}</em></div>` : ''}
    </div>` : ''}

    ${radar.length ? `
    <div>
      <div style="font-weight:800;font-size:12px;color:#6B4E23;margin-bottom:6px;">Emerging Issue Radar (Risiko Turunan yang Perlu Diantisipasi)</div>
      <div class="radar-grid">
        ${radar.slice(0, 4).map((ei: any) => `
          <div class="radar-card">
            <div class="rtitle">${esc(ei.emerging_issue)}</div>
            <div><b>Jalur Dampak:</b> ${esc(ei.causal_pathway)}</div>
            <div style="margin-top:3px;color:#6B4E23;"><b>Horizon:</b> ${esc(ei.time_horizon)} · <b>Keyakinan:</b> ${Math.round((ei.confidence || 0.75) * 100)}%</div>
            <div style="margin-top:2px;color:#354F3D;"><b>Indikator Pantau:</b> ${esc(ei.suggested_monitoring_indicator)}</div>
          </div>
        `).join('')}
      </div>
    </div>` : ''}

    <div class="page-foot">
      <span>RANAH Environmental Intelligence · ${esc(data.title)}</span>
      <span>Halaman 3</span>
    </div>
  </section>

  <!-- PAGE 4: SOLUTION DESIGN (THEORY OF CHANGE & KPI) -->
  <section class="page inner">
    <div class="page-top">
      <span>RANAH · Solution Design &amp; Monitoring</span>
      <span>04 / Theory of Change &amp; KPI</span>
    </div>

    <div>
      <div class="sec-kicker">Tahap 04 · Solution Design</div>
      <h2 class="sec-title heading">${esc(prog?.title || data.title)}</h2>
      <p style="font-size:11.5px;color:#4E5E53;margin:6px 0 12px;line-height:1.5;">${esc(prog?.goal || data.goal || '')}</p>

      <div class="toc-grid">
        ${(['inputs', 'activities', 'outputs', 'outcomes', 'impact'] as const)
          .map(
            (st) => `
          <div class="toc-col">
            <h4>${st}</h4>
            <ul>${(toc[st] || ['Menunggu pembaruan']).map((it: string) => `<li>${esc(it)}</li>`).join('')}</ul>
          </div>`
          )
          .join('')}
      </div>
    </div>

    ${kpis.length ? `
    <div>
      <div style="font-weight:800;font-size:13px;color:#223026;margin-bottom:8px;">Kerangka Indikator KPI (Output → Outcome → Impact)</div>
      <table class="ed-table">
        <thead>
          <tr>
            <th style="width:15%;">Level</th>
            <th style="width:45%;">Indikator Kinerja</th>
            <th style="width:20%;">Baseline</th>
            <th style="width:20%;">Target</th>
          </tr>
        </thead>
        <tbody>
          ${kpis.map((k: any) => `
            <tr>
              <td style="font-weight:700;color:#354F3D;">${esc(k.level)}</td>
              <td>${esc(k.indicator)}</td>
              <td style="color:#5A6A5F;">${esc(k.baseline)}</td>
              <td style="font-weight:700;color:#223026;">${esc(k.target)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}

    ${prog?.exit_strategy ? `
    <div class="callout">
      <div style="font-weight:800;color:#354F3D;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">
        Strategi Keberlanjutan (Exit Strategy)
      </div>
      ${esc(prog.exit_strategy)}
    </div>` : ''}

    <div style="margin-top:8px;font-size:10px;color:#6E7C72;background:#F8F7F2;border:1px solid #E9E3D8;border-radius:10px;padding:10px 12px;line-height:1.5;">
      <b>Catatan Tata Kelola &amp; Human-in-the-Loop:</b> Dokumen ini disusun sebagai rekomendasi awal berbasis bukti melalui platform <b>RANAH Environmental Intelligence</b>. Seluruh angka simulasi, baseline, dan target wajib divalidasi bersama masyarakat serta pemangku kepentingan di lapangan sebelum implementasi final.
    </div>

    <div class="page-foot">
      <span>RANAH Environmental Intelligence · https://ranah.myoin.id</span>
      <span>Halaman 4</span>
    </div>
  </section>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=980,height=840');
  if (!w) {
    window.print();
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}
