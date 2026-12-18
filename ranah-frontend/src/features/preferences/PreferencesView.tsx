import { useState } from 'react';
import { Sparkles, BookOpen, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import { emitMascotEvent } from '../../utils/mascotEvents';

const PREFS_KEY = 'ranah_persona_prefs';

export interface PersonaPrefs {
  tone: string;
  detail_level: string;
  focus: string;
  role: string;
  output_style: string;
  custom_instruction: string;
  sources: {
    uploaded_docs: boolean;
    personal_library: boolean;
    org_knowledge: boolean;
    external_refs: boolean;
  };
  analysis_prefs: {
    allow_assumptions: boolean;
    confirm_before_recommend: boolean;
    always_cite_sources: boolean;
    use_regional_data: boolean;
    allow_save_as_project: boolean;
  };
}

const DEFAULT_PREFS: PersonaPrefs = {
  tone: 'Santai & Hangat',
  detail_level: 'Seimbang',
  focus: 'Lingkungan & Pembangunan',
  role: 'Teman Belajar & Analis',
  output_style: 'Ringkasan + Visualisasi',
  custom_instruction:
    'Gunakan bahasa yang sederhana, selalu jelaskan istilah teknis, dan berikan rekomendasi berdasarkan bukti.',
  sources: {
    uploaded_docs: true,
    personal_library: true,
    org_knowledge: true,
    external_refs: true,
  },
  analysis_prefs: {
    allow_assumptions: false,
    confirm_before_recommend: true,
    always_cite_sources: true,
    use_regional_data: true,
    allow_save_as_project: true,
  },
};

export function loadPersonaPrefs(): PersonaPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function PreferencesView() {
  const [prefs, setPrefs] = useState<PersonaPrefs>(loadPersonaPrefs);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    setSaved(true);
    emitMascotEvent({
      mood: 'happy',
      message: 'Siap! Aku sudah mencatat cara terbaik untuk mendampingimu.',
      speak: true,
    });
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-8">
      <div className="bg-white border border-[#E9E3D8] rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-xl font-bold text-[#223026]">Cara RANAH Membantuku</h1>
          <p className="text-xs sm:text-sm text-[#4E5E53] mt-1">
            Atur gaya komunikasi, akses sumber pengetahuan, dan cara RANAH mendampingi analisis Anda.
          </p>
        </div>
        <button
          onClick={handleSave}
          className="px-5 py-2.5 rounded-2xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs sm:text-sm font-semibold transition"
        >
          Simpan Preferensi
        </button>
      </div>

      {saved && (
        <div className="p-3.5 rounded-2xl bg-[#E7EDE5] border border-[#79947B]/40 text-[#354F3D] text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Preferensi tersimpan dan langsung digunakan oleh RANAH AI pada percakapan berikutnya.
        </div>
      )}

      {/* A. Persona & Gaya Interaksi */}
      <section className="bg-white border border-[#E9E3D8] rounded-2xl p-5 space-y-4">
        <h2 className="font-heading text-sm font-bold text-[#223026] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#354F3D]" />
          A. Persona & Gaya Interaksi
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="font-semibold text-[#4E5E53] block mb-1">Gaya bahasa</label>
            <select
              value={prefs.tone}
              onChange={(e) => setPrefs({ ...prefs, tone: e.target.value })}
              className="w-full border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2]"
            >
              <option>Santai & Hangat</option>
              <option>Profesional</option>
              <option>Akademis</option>
            </select>
          </div>
          <div>
            <label className="font-semibold text-[#4E5E53] block mb-1">Cara menjelaskan</label>
            <select
              value={prefs.detail_level}
              onChange={(e) => setPrefs({ ...prefs, detail_level: e.target.value })}
              className="w-full border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2]"
            >
              <option>Sederhana</option>
              <option>Seimbang</option>
              <option>Mendalam</option>
            </select>
          </div>
          <div>
            <label className="font-semibold text-[#4E5E53] block mb-1">Fokus pendampingan</label>
            <select
              value={prefs.focus}
              onChange={(e) => setPrefs({ ...prefs, focus: e.target.value })}
              className="w-full border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2]"
            >
              <option>Lingkungan & Pembangunan</option>
              <option>Sosial & Pemberdayaan Komunitas</option>
              <option>Kebijakan & Tata Kelola</option>
              <option>Riset & Data Lingkungan</option>
            </select>
          </div>
          <div>
            <label className="font-semibold text-[#4E5E53] block mb-1">Peran pendamping</label>
            <select
              value={prefs.role}
              onChange={(e) => setPrefs({ ...prefs, role: e.target.value })}
              className="w-full border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2]"
            >
              <option>Teman Belajar & Analis</option>
              <option>Analis Riset</option>
              <option>Konsultan Program NGO</option>
            </select>
          </div>
          <div>
            <label className="font-semibold text-[#4E5E53] block mb-1">Bentuk hasil</label>
            <select
              value={prefs.output_style}
              onChange={(e) => setPrefs({ ...prefs, output_style: e.target.value })}
              className="w-full border border-[#E9E3D8] rounded-xl px-3 py-2 bg-[#F8F7F2]"
            >
              <option>Ringkasan + Visualisasi</option>
              <option>Ringkasan Singkat</option>
              <option>Laporan Terstruktur</option>
            </select>
          </div>
        </div>

        <div className="text-xs">
          <label className="font-semibold text-[#4E5E53] block mb-1">Instruksi pribadi untuk RANAH</label>
          <textarea
            rows={2}
            value={prefs.custom_instruction}
            onChange={(e) => setPrefs({ ...prefs, custom_instruction: e.target.value })}
            className="w-full border border-[#E9E3D8] rounded-xl px-3.5 py-2.5 bg-[#F8F7F2] text-[#223026]"
          />
        </div>
      </section>

      {/* B. Akses Dokumen & Pengetahuan */}
      <section className="bg-white border border-[#E9E3D8] rounded-2xl p-5 space-y-3">
        <h2 className="font-heading text-sm font-bold text-[#223026] flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#71899B]" />
          B. Akses Sumber Pengetahuan RANAH
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            { key: 'uploaded_docs', title: 'Dokumen yang saya unggah', desc: 'PDF, TXT, MD, CSV, XLSX proyek.' },
            { key: 'personal_library', title: 'Perpustakaan pengetahuan pribadi', desc: 'Referensi dan koleksi yang saya simpan.' },
            { key: 'org_knowledge', title: 'Pengetahuan organisasi', desc: 'Dokumen bersama sesuai izin akses.' },
            { key: 'external_refs', title: 'Referensi publik', desc: 'Sumber terbuka untuk riset lingkungan.' },
          ].map((item) => {
            const k = item.key as keyof PersonaPrefs['sources'];
            return (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8F7F2] border border-[#E9E3D8] cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-[#223026]">{item.title}</div>
                  <div className="text-[11px] text-[#4E5E53]">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.sources[k]}
                  onChange={(e) =>
                    setPrefs({ ...prefs, sources: { ...prefs.sources, [k]: e.target.checked } })
                  }
                  className="accent-[#354F3D] w-4 h-4 shrink-0"
                />
              </label>
            );
          })}
        </div>
      </section>

      {/* C. Preferensi Analisis */}
      <section className="bg-white border border-[#E9E3D8] rounded-2xl p-5 space-y-3">
        <h2 className="font-heading text-sm font-bold text-[#223026] flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#79947B]" />
          C. Preferensi Analisis & Kendali Pengguna
        </h2>
        <div className="space-y-2 text-xs">
          {[
            { key: 'confirm_before_recommend', label: 'Minta konfirmasi sebelum menyusun rekomendasi program' },
            { key: 'always_cite_sources', label: 'Selalu sertakan sumber dokumen & bukti dalam jawaban' },
            { key: 'use_regional_data', label: 'Gunakan data wilayah yang tersedia saat menganalisis' },
            { key: 'allow_assumptions', label: 'Izinkan membuat asumsi sementara jika data belum lengkap' },
            { key: 'allow_save_as_project', label: 'Izinkan menyimpan hasil percakapan menjadi proyek' },
          ].map((item) => {
            const k = item.key as keyof PersonaPrefs['analysis_prefs'];
            return (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F8F7F2] border border-[#E9E3D8] cursor-pointer"
              >
                <span className="text-[#223026] font-medium">{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs.analysis_prefs[k]}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      analysis_prefs: { ...prefs.analysis_prefs, [k]: e.target.checked },
                    })
                  }
                  className="accent-[#354F3D] w-4 h-4 shrink-0"
                />
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}
