/**
 * Halaman Perpustakaan (Knowledge Center RANAH).
 * Tempat pengguna ngajarin RANAH: bisa upload file (PDF, TXT, MD, CSV, XLSX, JSON),
 * tempel URL artikel web buat di-scrape langsung ke MySQL, atau cari potongan referensi.
 */
import { useEffect, useState } from 'react';
import { Upload, Search, Trash2, FileText, CheckCircle2, FolderOpen, BookOpen, Globe } from 'lucide-react';
import { api } from '../../services/api';
import { KnowledgeDoc } from '../../types/ranah';
import { emitMascotEvent } from '../../utils/mascotEvents';
import { pushRanahNotification } from '../../utils/notifications';

const COLLECTIONS = [
  { id: 'dokumen_organisasi', label: 'Dokumen Organisasi' },
  { id: 'referensi_penelitian', label: 'Referensi Penelitian' },
  { id: 'dataset_wilayah', label: 'Dataset Wilayah' },
  { id: 'kebijakan_regulasi', label: 'Kebijakan & Regulasi' },
];

export function KnowledgeCenterView() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [selectedCollection, setSelectedCollection] = useState('dokumen_organisasi');
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [searchRes, setSearchRes] = useState<any>(null);
  const [scrapeUrlInput, setScrapeUrlInput] = useState('');
  const [scraping, setScraping] = useState(false);

  const refresh = async () => {
    const d = await api.listDocuments();
    setDocs(d);
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg('');
    try {
      const res = await api.uploadDocument(file, selectedCollection);
      setStatusMsg(
        `Dokumen "${res.document.filename}" berhasil ditambahkan ke Knowledge Center dan langsung terhubung ke RANAH AI.`
      );
      emitMascotEvent({
        mood: 'proud',
        message: 'Yeay! Pengetahuan baruku bertambah dari dokumen yang kamu unggah!',
        speak: true,
      });
      pushRanahNotification('Dokumen Dipelajari', `"${res.document.filename}" telah terhubung ke Perpustakaan RANAH.`);
      await refresh();
    } catch (err: any) {
      setStatusMsg(`Gagal menambahkan dokumen: ${err.message}`);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteDocument(id);
    await refresh();
  };

  const handleSearch = async () => {
    if (!searchQ.trim()) return;
    const res = await api.searchKnowledge(searchQ, 4);
    setSearchRes(res);
  };

  const handleScrapeUrl = async () => {
    if (!scrapeUrlInput.trim() || scraping) return;
    setScraping(true);
    setStatusMsg('');
    try {
      const res = await api.scrapeUrl(scrapeUrlInput.trim(), selectedCollection);
      setScrapeUrlInput('');
      setStatusMsg(`Artikel "${res.title}" berhasil di-scrape, disimpan ke database MySQL, dan dipelajari RANAH AI!`);
      emitMascotEvent({
        mood: 'proud',
        message: 'Yeay! Artikel web baru berhasil aku pelajari dan simpan di Perpustakaan!',
        speak: true,
      });
      await refresh();
    } catch (err: any) {
      setStatusMsg(`Gagal mengambil artikel URL: ${err.message}`);
    } finally {
      setScraping(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-2xl border border-[#E9E3D8] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#354F3D]" />
            <h2 className="font-heading text-base font-bold text-[#223026]">Knowledge Center RANAH</h2>
            <span className="inline-flex items-center gap-1 text-[10px] px-2.5 py-0.5 rounded-full bg-[#E7EDE5] text-[#354F3D] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#5D8A66]" />
              Active
            </span>
          </div>
          <p className="text-xs text-[#4E5E53] mt-1">
            Perkaya pengetahuan RANAH AI dengan menambahkan dokumen organisasi, laporan lapangan, referensi penelitian, atau dataset proyek.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCollection}
            onChange={(e) => setSelectedCollection(e.target.value)}
            className="text-xs border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2] text-[#223026]"
          >
            {COLLECTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                Koleksi: {c.label}
              </option>
            ))}
          </select>
          <label className="cursor-pointer px-4 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold flex items-center gap-1.5 transition">
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Sedang mengindeks dokumen...' : 'Tambah Dokumen / Referensi'}
            <input type="file" className="hidden" accept=".pdf,.txt,.md,.csv,.xlsx,.xls,.json" onChange={handleUpload} />
          </label>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {/* Polite Web Article Scraper Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#E9E3D8] flex flex-wrap items-center gap-2.5 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-[#354F3D]">
          <Globe className="w-4 h-4" />
          Ambil Artikel Web (Scraping):
        </div>
        <input
          type="url"
          value={scrapeUrlInput}
          onChange={(e) => setScrapeUrlInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleScrapeUrl()}
          placeholder="Tempel tautan artikel/laporan lingkungan (https://...)"
          className="flex-1 min-w-[220px] border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2]"
        />
        <button
          onClick={handleScrapeUrl}
          disabled={scraping || !scrapeUrlInput.trim()}
          className="px-4 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] disabled:opacity-50 text-white font-semibold"
        >
          {scraping ? 'Mengambil & Menyimpan...' : 'Simpan ke Database'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Document Repository */}
        <div className="lg:col-span-7 bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-emerald-600" />
              Sumber Pengetahuan Terhubung ({docs.length} dokumen)
            </h3>
            <span className="text-[11px] text-slate-500">PDF · Markdown · TXT · CSV · XLSX</span>
          </div>

          <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
            {docs.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="truncate">
                    <div className="font-semibold text-slate-800 truncate">{d.filename}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {d.source_type === 'seed' ? 'Referensi Dasar RANAH' : `Koleksi: ${d.topic.replace(/_/g, ' ')}`} ·{' '}
                      {d.chunk_count} bagian terindeks
                    </div>
                  </div>
                </div>
                {d.source_type !== 'seed' && (
                  <button
                    onClick={() => handleDelete(d.id)}
                    className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50"
                    title="Hapus dokumen"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Source Explorer */}
        <div className="lg:col-span-5 bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Search className="w-4 h-4 text-sky-600" />
            Telusuri Sumber yang Digunakan RANAH
          </h3>
          <p className="text-xs text-slate-500">
            Cek bagian dokumen mana yang dijadikan rujukan oleh RANAH AI untuk topik tertentu.
          </p>
          <div className="flex gap-2">
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Cari topik, misal: PLTS desa, DAS, bank sampah..."
              className="flex-1 text-xs border border-slate-300 rounded-lg px-3 py-2"
            />
            <button onClick={handleSearch} className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
              Cari
            </button>
          </div>

          {searchRes && (
            <div className="space-y-2 text-xs max-h-[340px] overflow-y-auto">
              {searchRes.knowledge_gap && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                  Belum ditemukan referensi kuat untuk kata kunci ini. Anda dapat mengunggah dokumen terkait di atas.
                </div>
              )}
              {searchRes.results.map((r: any) => (
                <div key={r.chunk_id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-emerald-800">
                    {r.filename} · {r.section}
                  </div>
                  <div className="text-slate-600 line-clamp-3 mt-1">{r.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
