/**
 * Halaman Project Workspace — semua percakapan yang disimpan jadi proyek ngumpul di sini.
 * Isinya lengkap: tujuan, peta masalah interaktif, skenario, Theory of Change, KPI,
 * ubah status proyek, plus pratinjau & cetak PDF dokumen (Laporan, Proposal, TOR).
 */
import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  FolderKanban,
  MessageCircle,
  Trash2,
  FileText,
  Printer,
  CheckCircle2,
  CircleDashed,
  MapPin,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { SystemsMapCanvas } from '../../components/graphs/SystemsMapCanvas';
import { EChartBox } from '../../components/visualization/EChartBox';
import { openRanahEditorialPrint } from '../../utils/printRanahReport';

interface Props {
  onStartChat: (prompt: string) => void;
}

const STATUSES = ['Dalam perencanaan', 'Berjalan', 'Monitoring', 'Selesai'];

const DOC_TYPES: { id: 'tor' | 'proposal' | 'laporan'; label: string }[] = [
  { id: 'laporan', label: 'Laporan Analisis' },
  { id: 'proposal', label: 'Proposal Program' },
  { id: 'tor', label: 'TOR / Kerangka Acuan' },
];

export function ProjectsView({ onStartChat }: Props) {
  const [projects, setProjects] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [docPreview, setDocPreview] = useState<{ docType: 'tor' | 'proposal' | 'laporan'; label: string; markdown: string } | null>(null);
  const [error, setError] = useState('');

  const refresh = async (selectId?: string) => {
    setLoading(true);
    try {
      const list = await api.listProjects();
      setProjects(list);
      const target = selectId || selected?.id || list[0]?.id;
      if (target) {
        setSelected(await api.getProject(target));
      } else {
        setSelected(null);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const openProject = async (id: string) => {
    setDocPreview(null);
    setSelected(await api.getProject(id));
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Hapus proyek ini? Percakapan aslinya tidak ikut terhapus.')) return;
    await api.deleteProject(id);
    setSelected(null);
    setDocPreview(null);
    await refresh();
  };

  const handleStatus = async (status: string) => {
    if (!selected) return;
    await api.updateProject(selected.id, { status });
    await refresh(selected.id);
  };

  const openDocument = async (docType: 'tor' | 'proposal' | 'laporan') => {
    if (!selected) return;
    const doc = await api.getProjectDocument(selected.id, docType);
    setDocPreview({ docType, label: doc.label, markdown: doc.markdown });
  };

  const handleEditorialPrint = (docType: 'tor' | 'proposal' | 'laporan' = 'laporan') => {
    if (!selected || !session) return;
    openRanahEditorialPrint({
      docType,
      title: selected.title,
      status: selected.status,
      location: session.location,
      domainLabel: session.domain_label,
      savedAt: session.saved_at,
      goal: session.goal,
      known: session.known,
      sources: session.sources,
      systemsMap: art.systems_map,
      scenario: art.scenario,
      program: art.program,
    });
  };

  const session = selected?.session;
  const art = session?.artifacts || {};
  const prog = art.program;
  const scen = art.scenario;

  if (loading && projects.length === 0) {
    return <div className="text-sm text-[#4E5E53]">Memuat proyek...</div>;
  }

  if (projects.length === 0) {
    return (
      <div className="max-w-xl mx-auto text-center bg-white border border-[#E9E3D8] rounded-3xl p-8 space-y-3">
        <FolderKanban className="w-9 h-9 text-[#79947B] mx-auto" />
        <h2 className="font-heading text-lg font-bold text-[#223026]">Belum ada proyek</h2>
        <p className="text-sm text-[#4E5E53] leading-relaxed">
          Proyek lahir dari percakapan. Ceritakan persoalanmu kepada RANAH, lalu tekan
          <b> Simpan sebagai Proyek </b> di halaman percakapan. Semua peta, skenario, dan rancangan program ikut tersimpan.
        </p>
        <button
          onClick={() => onStartChat('Saya ingin memahami dan menyelesaikan masalah lingkungan di wilayah saya')}
          className="px-5 py-2.5 rounded-2xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-sm font-semibold"
        >
          Mulai bercerita
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 pb-8 print:block">
      {/* Project list */}
      <aside className="lg:col-span-3 bg-white border border-[#E9E3D8] rounded-2xl p-3 space-y-2 h-fit print:hidden">
        <div className="text-xs font-bold uppercase tracking-wider text-[#4E5E53] px-1">Proyek Saya</div>
        {projects.map((p) => (
          <button
            key={p.id}
            onClick={() => openProject(p.id)}
            className={`w-full text-left p-3 rounded-xl border text-xs transition ${
              selected?.id === p.id
                ? 'bg-[#E7EDE5] border-[#79947B]/50'
                : 'bg-white border-[#E9E3D8] hover:bg-[#F8F7F2]'
            }`}
          >
            <div className="font-semibold text-[#223026] leading-snug">{p.title}</div>
            <div className="text-[10px] text-[#4E5E53] mt-1">{p.status}</div>
          </button>
        ))}
      </aside>

      {selected && session && (
        <section className="lg:col-span-9 space-y-4">
          {/* Header */}
          <div className="bg-white border border-[#E9E3D8] rounded-2xl p-5 space-y-3 print:border-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#79947B]">Project Workspace</div>
                <h1 className="font-heading text-xl font-bold text-[#223026]">{selected.title}</h1>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#4E5E53] mt-1">
                  {session.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {session.location}
                    </span>
                  )}
                  <span>{session.domain_label}</span>
                  <span>Disimpan {session.saved_at}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <select
                  value={selected.status}
                  onChange={(e) => handleStatus(e.target.value)}
                  aria-label="Status proyek"
                  className="text-xs border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2] font-medium"
                >
                  {STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    onStartChat(
                      `Saya ingin melanjutkan proyek "${selected.title}". Tolong bantu perbarui analisis dan langkah berikutnya.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Lanjutkan dengan RANAH
                </button>
                <button
                  onClick={() => handleDelete(selected.id)}
                  aria-label="Hapus proyek"
                  className="w-9 h-9 rounded-xl border border-[#E9E3D8] text-[#7A877D] hover:text-[#B96D61] hover:bg-[#B96D61]/10 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8F7F2] border border-[#E9E3D8] text-sm text-[#223026]">
              <span className="font-semibold">Tujuan:</span> {session.goal}
            </div>
          </div>

          {/* Known vs missing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E9E3D8] rounded-2xl p-4 space-y-2">
              <div className="text-sm font-bold text-[#223026]">Yang sudah RANAH pahami</div>
              {session.known.map((k: string, i: number) => (
                <div key={i} className="flex items-start gap-2 text-xs text-[#223026]">
                  <CheckCircle2 className="w-4 h-4 text-[#5D8A66] shrink-0 mt-0.5" /> <span>{k}</span>
                </div>
              ))}
            </div>
            <div className="bg-white border border-[#E9E3D8] rounded-2xl p-4 space-y-2">
              <div className="text-sm font-bold text-[#223026]">Masih perlu dilengkapi</div>
              {session.missing.length === 0 && (
                <div className="text-xs text-[#4E5E53]">Semua tahap utama sudah tersedia.</div>
              )}
              {session.missing.map((k: string, i: number) => (
                <div key={i} className="flex items-start gap-2 text-xs text-[#4E5E53]">
                  <CircleDashed className="w-4 h-4 text-[#D8B98A] shrink-0 mt-0.5" /> <span>{k}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Problem map */}
          {art.systems_map && (
            <div className="space-y-2">
              <div className="text-sm font-bold text-[#223026]">Peta Masalah</div>
              <SystemsMapCanvas
                graph={art.systems_map}
                height={340}
                onNodeAsk={(label, cat) =>
                  onStartChat(`Dalam proyek "${selected.title}", jelaskan lebih dalam faktor ${cat} "${label}"`)
                }
              />
            </div>
          )}

          {/* Scenario */}
          {scen?.fcm && (
            <div className="bg-white border border-[#E9E3D8] rounded-2xl p-4 space-y-3">
              <div className="text-sm font-bold text-[#223026]">Skenario & Risiko Turunan</div>
              <EChartBox chart={scen.fcm.chart} height={260} />
              <div className="text-[11px] text-[#4E5E53] bg-[#F8F7F2] p-2.5 rounded-lg">
                {scen.fcm.uncertainty_note}
              </div>
              {(scen.fcm.emerging_issue_radar || []).map((ei: any, i: number) => (
                <div key={i} className="p-3 rounded-xl bg-[#D8B98A]/18 border border-[#D8B98A]/50 text-xs space-y-1">
                  <div className="font-bold text-[#223026]">{ei.emerging_issue}</div>
                  <div className="text-[#4E5E53]">{ei.causal_pathway}</div>
                  <div className="text-[#4E5E53]">
                    {ei.time_horizon} · keyakinan {Math.round(ei.confidence * 100)}% · {ei.classification}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Program */}
          {prog && (
            <div className="bg-white border border-[#E9E3D8] rounded-2xl p-4 space-y-3">
              <div className="text-sm font-bold text-[#223026]">Theory of Change & Indikator</div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 text-xs">
                {(['inputs', 'activities', 'outputs', 'outcomes', 'impact'] as const).map((st) => (
                  <div key={st} className="p-3 rounded-xl bg-[#F8F7F2] border border-[#E9E3D8] space-y-1.5">
                    <div className="text-[11px] font-bold uppercase text-[#354F3D]">{st}</div>
                    <ul className="list-disc pl-4 space-y-1 text-[#223026]">
                      {(prog.theory_of_change?.[st] || []).map((it: string, i: number) => (
                        <li key={i}>{it}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#E9E3D8] text-[#4E5E53]">
                    <th className="py-1.5">Level</th>
                    <th className="py-1.5">Indikator</th>
                    <th className="py-1.5">Baseline</th>
                    <th className="py-1.5">Target</th>
                  </tr>
                </thead>
                <tbody>
                  {(prog.kpis || []).map((k: any, i: number) => (
                    <tr key={i} className="border-b border-[#F1ECE2]">
                      <td className="py-2 font-semibold text-[#354F3D]">{k.level}</td>
                      <td className="py-2">{k.indicator}</td>
                      <td className="py-2 text-[#4E5E53]">{k.baseline}</td>
                      <td className="py-2 font-medium">{k.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[11px] text-[#4E5E53]">
                Baseline dan target di atas adalah draf ilustratif; validasi dengan data lapangan sebelum dipakai.
              </p>
            </div>
          )}

          {/* Documents */}
          <div className="bg-white border border-[#E9E3D8] rounded-2xl p-4 space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#223026]">Dokumen &amp; Laporan Editorial (PDF A4)</div>
              <button
                onClick={() => handleEditorialPrint('laporan')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold transition"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak PDF Editorial (RANAH Report)
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {DOC_TYPES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => openDocument(d.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-xs font-semibold text-[#223026]"
                >
                  <FileText className="w-3.5 h-3.5 text-[#354F3D]" /> Pratinjau {d.label}
                </button>
              ))}
            </div>
          </div>
          {error && <div className="text-xs text-[#B96D61]">{error}</div>}
        </section>
      )}

      {/* Document preview modal */}
      {docPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-3 print:static print:bg-transparent print:p-0"
          onClick={() => setDocPreview(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[90dvh] flex flex-col border border-[#E9E3D8] print:max-h-none print:border-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#E9E3D8] print:hidden">
              <span className="font-heading font-bold text-[#223026]">{docPreview.label}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleEditorialPrint(docPreview.docType)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak / Simpan PDF Editorial
                </button>
                <button
                  onClick={() => setDocPreview(null)}
                  aria-label="Tutup pratinjau"
                  className="w-8 h-8 rounded-full hover:bg-[#F8F7F2] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-6 markdown-body print:overflow-visible">
              <ReactMarkdown>{docPreview.markdown}</ReactMarkdown>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
