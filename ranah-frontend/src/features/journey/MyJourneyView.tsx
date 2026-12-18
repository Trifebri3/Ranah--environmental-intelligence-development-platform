import { useState } from 'react';
import { Compass, Leaf, Sprout, Trophy, CheckCircle2, ArrowRight } from 'lucide-react';
import { emitMascotEvent } from '../../utils/mascotEvents';
import { pushRanahNotification } from '../../utils/notifications';

interface Props {
  onStartChat: (prompt: string) => void;
}

const STORAGE_KEY = 'ranah_eco_challenge_days';

const PERSONAL_CARDS = [
  {
    title: 'Eco Travel',
    desc: 'Rencanakan wisata ramah lingkungan yang menghargai alam dan budaya lokal.',
    icon: Compass,
    bg: 'bg-[#71899B]/15 text-[#2E4A5E]',
    prompt: 'Aku ingin merencanakan wisata alam ramah lingkungan ke desa pesisir atau pulau alami. Bantu susun rencana dan perilaku wisata bertanggung jawab.',
  },
  {
    title: 'Green Lifestyle',
    desc: 'Bangun kebiasaan berkelanjutan sehari-hari dengan langkah kecil yang realistis.',
    icon: Leaf,
    bg: 'bg-[#E7EDE5] text-[#354F3D]',
    prompt: 'Bantu aku membangun kebiasaan hidup ramah lingkungan sehari-hari mulai dari pengelolaan sampah rumah tangga dan hemat energi.',
  },
  {
    title: 'My Green Space',
    desc: 'Kelola kebun rumah, balkon hijau, atau ruang tanam komunitas.',
    icon: Sprout,
    bg: 'bg-[#79947B]/20 text-[#354F3D]',
    prompt: 'Bagaimana cara memulai ruang hijau atau kebun produktif sederhana di halaman/balkon rumah untuk membantu lingkungan?',
  },
  {
    title: 'My Challenges',
    desc: 'Ikuti tantangan lingkungan mingguan bersama Tunas dan pantau dampak kecilmu.',
    icon: Trophy,
    bg: 'bg-[#D8B98A]/30 text-[#6B4E23]',
    prompt: 'Berikan ide tantangan ramah lingkungan 7 hari yang seru dan mudah dilakukan di rumah maupun kampus.',
  },
];

export function MyJourneyView({ onStartChat }: Props) {
  const [completedDays, setCompletedDays] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [1, 2, 3];
    } catch {
      return [1, 2, 3];
    }
  });

  const toggleDay = (day: number) => {
    const exists = completedDays.includes(day);
    const next = exists
      ? completedDays.filter((d) => d !== day)
      : [...completedDays, day].sort((a, b) => a - b);
    setCompletedDays(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));

    if (!exists) {
      if (next.length === 7) {
        emitMascotEvent({
          mood: 'excited',
          message: 'Luar biasa! Kamu berhasil menyelesaikan tantangan 7 hari bebas plastik sekali pakai!',
          speak: true,
        });
        pushRanahNotification('Challenge 7 Hari Selesai!', 'Selamat! Kamu menuntaskan tantangan bebas plastik sekali pakai.');
      } else {
        emitMascotEvent({
          mood: 'proud',
          message: `Keren! Hari ke-${day} selesai. Total ${next.length} dari 7 hari tercapai!`,
          speak: true,
        });
        pushRanahNotification('Progres Eco Challenge', `Hari ke-${day} tercatat (${next.length}/7 hari).`);
      }
    }
  };

  const progressPct = Math.round((completedDays.length / 7) * 100);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      <div className="bg-white border border-[#E9E3D8] rounded-3xl p-6 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-widest text-[#79947B]">
          Ruang Pribadiku
        </div>
        <h1 className="font-heading text-2xl font-bold text-[#223026]">
          Perjalanan kecil menuju kehidupan berkelanjutan
        </h1>
        <p className="text-sm text-[#4E5E53] max-w-2xl leading-relaxed">
          Tidak semua langkah untuk bumi harus dimulai dari proyek besar. Di sini RANAH menemani kebiasaan ramah lingkungan, wisata bertanggung jawab, dan tantangan harianmu.
        </p>
      </div>

      {/* Interactive Weekly Challenge */}
      <section className="bg-[#E7EDE5]/70 border border-[#DCE5D9] rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#354F3D]">
              Challenge Minggu Ini
            </div>
            <h2 className="font-heading text-lg font-bold text-[#223026] mt-0.5">
              “Kurangi penggunaan plastik sekali pakai selama 7 hari.”
            </h2>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-white border border-[#DCE5D9] text-sm font-bold text-[#354F3D]">
            {completedDays.length} / 7 Hari ({progressPct}%)
          </div>
        </div>

        <div className="h-2.5 rounded-full bg-white overflow-hidden border border-[#DCE5D9]">
          <div
            className="h-full rounded-full bg-[#354F3D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-7 gap-2">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => {
            const done = completedDays.includes(day);
            return (
              <button
                key={day}
                onClick={() => toggleDay(day)}
                className={`py-2.5 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition ${
                  done
                    ? 'bg-[#354F3D] text-white border-[#354F3D]'
                    : 'bg-white text-[#4E5E53] border-[#E9E3D8] hover:border-[#79947B]'
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 ${done ? 'text-[#E7EDE5]' : 'text-[#D8B98A]'}`} />
                <span>H-{day}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 Personal Buddy Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {PERSONAL_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              onClick={() => onStartChat(card.prompt)}
              className="text-left bg-white border border-[#E9E3D8] hover:border-[#79947B] rounded-2xl p-5 transition flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${card.bg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-[#223026]">{card.title}</h3>
                  <p className="text-xs sm:text-sm text-[#4E5E53] mt-1 leading-relaxed">{card.desc}</p>
                </div>
              </div>
              <div className="text-xs font-semibold text-[#354F3D] inline-flex items-center gap-1">
                Mulai obrolan dengan RANAH <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
