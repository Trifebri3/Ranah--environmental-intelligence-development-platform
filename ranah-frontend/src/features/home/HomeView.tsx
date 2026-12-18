/**
 * Halaman Beranda RANAH — pintu masuk yang tenang dan ramah.
 * Pengguna bisa langsung cerita atau klik mikrofon, pilih pintasan cepat,
 * lihat proyek nyata dari MySQL, dan cek insight lingkungan terkini.
 */
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
  Search,
  GitFork,
  BarChart3,
  Compass,
  Leaf,
  Activity,
  Paperclip,
  Database,
  MapPin,
  Send,
  ArrowRight,
  Droplets,
  Sun,
  Recycle,
  Mic,
  MicOff,
} from 'lucide-react';
import { RanahLogo } from '../../components/shared/RanahLogo';
import { startIndonesianListening, ListeningSession } from '../../utils/voice';
import { useRef } from 'react';

interface Props {
  onStartChat: (prompt: string) => void;
  onNavigate: (tab: string) => void;
}

const QUICK_ACTIONS = [
  {
    title: 'Eksplorasi Isu',
    desc: 'Pahami konteks, tren, dan temuan terbaru',
    icon: Search,
    prompt: 'Jelaskan potensi pengembangan energi surya komunal dan tantangannya di desa pedesaan',
  },
  {
    title: 'Pemetaan Masalah',
    desc: 'Temukan akar masalah dan hubungan sistem',
    icon: GitFork,
    prompt: 'Buatkan analisis DPSIR untuk masalah kekeringan dan degradasi DAS di desa',
  },
  {
    title: 'Analisis Data',
    desc: 'Olah dan temukan pola dari data lingkungan',
    icon: BarChart3,
    prompt: 'Analisis data wilayah yang tersedia, tampilkan korelasi, segmentasi kerentanan, dan anomali',
  },
  {
    title: 'Skenario Masa Depan',
    desc: 'Simulasikan dampak dan berbagai kemungkinan',
    icon: Compass,
    prompt: 'Simulasikan skenario 5 tahun jika kita menambah PLTS 40 kW dan pengelolaan sampah 30% di desa pesisir',
  },
  {
    title: 'Rancang Program',
    desc: 'Susun intervensi berbasis bukti dan kebutuhan lokal',
    icon: Leaf,
    prompt: 'Rancang Theory of Change dan KPI untuk program energi surya di Desa Sumber Jaya',
  },
  {
    title: 'Pantau Dampak',
    desc: 'Ikuti progres, hasil, dan pembelajaran program',
    icon: Activity,
    prompt: 'Susun daftar KPI, baseline, dan target untuk memonitor program pengelolaan sampah desa',
  },
];

const RECENT_INSIGHTS = [
  {
    icon: Droplets,
    color: 'text-[#71899B] bg-[#71899B]/15',
    text: 'Risiko kekeringan meningkat di wilayah dengan tutupan hutan rendah',
    prompt: 'Analisis hubungan tutupan hutan dan ketersediaan air pada data wilayah',
  },
  {
    icon: Sun,
    color: 'text-[#9A6F2E] bg-[#D8B98A]/25',
    text: 'Potensi energi surya tinggi untuk mendukung ekonomi produktif desa',
    prompt: 'Jelaskan bagaimana PLTS komunal meningkatkan produktivitas UMKM desa',
  },
  {
    icon: Recycle,
    color: 'text-[#354F3D] bg-[#E7EDE5]',
    text: 'Penguatan pengelolaan sampah berbasis komunitas menekan pencemaran air',
    prompt: 'Bagaimana model bank sampah dan TPS 3R meningkatkan kualitas air desa?',
  },
];

export function HomeView({ onStartChat, onNavigate }: Props) {
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [realProjects, setRealProjects] = useState<any[]>([]);
  const listenRef = useRef<ListeningSession | null>(null);

  useEffect(() => {
    api.listProjects().then(setRealProjects).catch(() => {});
  }, []);

  const toggleMic = () => {
    if (listening) {
      listenRef.current?.stop();
      setListening(false);
      return;
    }
    setListening(true);
    listenRef.current = startIndonesianListening({
      onInterim: (txt) => setQuery(txt),
      onFinal: (txt) => {
        setQuery(txt);
        setListening(false);
        onStartChat(txt);
      },
      onEnd: () => setListening(false),
    });
  };

  const handleSubmit = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    onStartChat(trimmed);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-7 pb-8">
      {/* Calm Welcome Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-white border border-[#E9E3D8] p-6 sm:p-8 shadow-sm">
        {/* Subtle botanical hills SVG background */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 220"
          className="pointer-events-none absolute right-0 top-0 h-full w-full sm:w-2/3 opacity-45 object-cover"
          preserveAspectRatio="none"
        >
          <path d="M220 220 C350 110, 480 150, 620 80 C700 40, 760 60, 800 40 L800 220 Z" fill="#E7EDE5" />
          <path d="M360 220 C480 150, 580 170, 720 110 C760 92, 785 95, 800 90 L800 220 Z" fill="#79947B" fillOpacity="0.22" />
          <circle cx="670" cy="48" r="24" fill="#D8B98A" fillOpacity="0.28" />
        </svg>

        <div className="relative space-y-5">
          <div className="space-y-2 max-w-2xl">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#223026] tracking-tight">
              Selamat datang di RANAH
            </h1>
            <p className="text-sm sm:text-base text-[#4E5E53] leading-relaxed">
              Ruang kerja cerdas untuk memahami, menganalisis, dan merancang solusi isu lingkungan secara kolaboratif, berbasis data, dan berdampak.
            </p>
          </div>

          {/* Primary Conversation-Led Input */}
          <div className="bg-[#FFFFFF] border border-[#E9E3D8] rounded-2xl p-3 sm:p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-3">
              <RanahLogo size={28} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                aria-label="Tanyakan persoalan lingkungan kepada RANAH AI"
                placeholder="Tanyakan apa pun tentang isu lingkungan, data, program, atau wilayah Anda..."
                className="flex-1 text-sm sm:text-base text-[#223026] placeholder:text-[#7A877D] bg-transparent focus:outline-none py-1"
              />
              <button
                onClick={toggleMic}
                aria-label={listening ? 'Hentikan rekam suara' : 'Bicara dengan mikrofon'}
                title={listening ? 'Mendengarkan... klik untuk berhenti' : 'Tanya dengan suara (Voice-to-Text)'}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition ${
                  listening
                    ? 'bg-[#B96D61] text-white animate-pulse'
                    : 'bg-[#F8F7F2] hover:bg-[#E7EDE5] text-[#354F3D] border border-[#E9E3D8]'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                onClick={handleSubmit}
                disabled={!query.trim()}
                aria-label="Mulai percakapan dengan RANAH AI"
                className="min-w-[44px] min-h-[44px] rounded-full bg-[#354F3D] hover:bg-[#2A4031] disabled:opacity-40 text-white flex items-center justify-center transition shadow-sm"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#F1ECE2]">
              <button
                onClick={() => onNavigate('pengetahuan')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-xs font-medium text-[#354F3D] transition"
              >
                <Paperclip className="w-3.5 h-3.5" />
                Unggah Dokumen
              </button>
              <button
                onClick={() => onNavigate('analisis')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-xs font-medium text-[#354F3D] transition"
              >
                <Database className="w-3.5 h-3.5" />
                Gunakan Data
              </button>
              <button
                onClick={() => onStartChat('Saya ingin menganalisis kondisi wilayah desa pesisir, dari mana sebaiknya kita mulai?')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-xs font-medium text-[#354F3D] transition"
              >
                <MapPin className="w-3.5 h-3.5" />
                Pilih Wilayah
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mulai dengan cepat (6 gentle cards) */}
      <section className="space-y-3">
        <h2 className="font-heading text-base font-bold text-[#223026]">Mulai dengan cepat</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                onClick={() => onStartChat(item.prompt)}
                className="text-left bg-white hover:bg-[#FDFCF9] border border-[#E9E3D8] hover:border-[#79947B] rounded-2xl p-4 transition flex items-start gap-3.5 shadow-[0_1px_2px_rgba(34,48,38,0.03)]"
              >
                <div className="w-10 h-10 rounded-xl bg-[#E7EDE5] text-[#354F3D] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="font-heading text-sm font-bold text-[#223026]">{item.title}</div>
                  <div className="text-xs text-[#4E5E53] leading-relaxed">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Row: Proyek Aktif & Insight Terkini */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[#223026]">Proyek Aktif</h2>
            <button
              onClick={() => onNavigate('proyek')}
              className="text-xs font-semibold text-[#354F3D] hover:underline inline-flex items-center gap-1"
            >
              Lihat semua <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {realProjects.length === 0 ? (
            <div className="bg-white border border-[#E9E3D8] rounded-2xl p-5 text-xs sm:text-sm text-[#4E5E53] space-y-2">
              <div className="font-heading font-bold text-[#223026]">Belum ada proyek tersimpan</div>
              <p className="leading-relaxed">
                Mulai percakapan bersama RANAH AI, lalu tekan <b>Simpan sebagai Proyek</b> agar peta masalah, skenario, dan rancangan program Anda muncul di sini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {realProjects.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  onClick={() => onNavigate('proyek')}
                  className="text-left bg-white border border-[#E9E3D8] hover:border-[#79947B] rounded-2xl overflow-hidden transition flex flex-col"
                >
                  <div className="h-16 bg-gradient-to-br from-[#79947B]/25 to-[#E7EDE5] p-3 flex items-end">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/90 text-[#354F3D]">
                      {p.status}
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1.5 flex-1">
                    <div className="font-heading text-sm font-bold text-[#223026] line-clamp-2">{p.title}</div>
                    <div className="text-[11px] text-[#4E5E53] flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" /> {p.summary?.location || 'Wilayah Sasaran'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-3">
          <h2 className="font-heading text-base font-bold text-[#223026]">Insight Terkini</h2>
          <div className="space-y-2.5">
            {RECENT_INSIGHTS.map((ins, idx) => {
              const Icon = ins.icon;
              return (
                <button
                  key={idx}
                  onClick={() => onStartChat(ins.prompt)}
                  className="w-full text-left bg-white border border-[#E9E3D8] hover:border-[#79947B] rounded-2xl p-3.5 transition flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${ins.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs sm:text-sm font-medium text-[#223026] leading-snug">{ins.text}</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#79947B] shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
