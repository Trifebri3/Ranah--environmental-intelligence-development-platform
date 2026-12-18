/**
 * Maskot hidup RANAH: "Tunas" 🌱
 * Bisa ngikutin kursor, kedip alami, bebas diseret ke mana saja (drag & drop),
 * bisa diperbesar/diperkecil, punya 8 ekspresi lucu, bisa usil makan teks di layar,
 * dan bisa diajak ngobrol pakai suara anak-anak imut (neural voice id-ID).
 */
import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  MousePointer2,
  Sparkles,
  X,
  MessageCircle,
  ZoomIn,
  ZoomOut,
  Cookie,
  Mic,
  MicOff,
  Send,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import {
  MascotMood,
  MascotEventDetail,
  playMascotSound,
  playChompSound,
  speakIndonesian,
} from '../../utils/mascotEvents';
import { api } from '../../services/api';
import { startIndonesianListening, stripMarkdownForSpeech, ListeningSession } from '../../utils/voice';

const POS_KEY = 'ranah_mascot_pos';
const SCALE_KEY = 'ranah_mascot_scale';

const FUN_INTERACTIONS: { mood: MascotMood; text: string }[] = [
  { mood: 'happy', text: 'Halo! Aku Tunas, sahabat RANAH AI. Kamu bisa seret aku ke mana aja lho!' },
  { mood: 'wink', text: 'Hihi, kamu klik aku ya? Coba pencet tombol Usil kalau mau lihat aku makan teks!' },
  { mood: 'excited', text: 'Yeay! Setiap langkah kecil untuk lingkungan punya dampak besar lho!' },
  { mood: 'curious', text: 'Hmm, kamu punya dokumen PDF atau data desa? Unggah di Perpustakaan biar aku pelajari!' },
  { mood: 'surprised', text: 'Eh, geli tau! Hehe, kamu juga bisa perbesar atau perkecil badanku lho!' },
  { mood: 'proud', text: 'Keren banget! Di RANAH semua analisis pakai bukti nyata, bukan tebak-tebakan.' },
];

const MOOD_BUTTONS: { mood: MascotMood; emoji: string; label: string; line: string }[] = [
  { mood: 'happy', emoji: '😊', label: 'Ceria', line: 'Halo! Aku Tunas, siap bantu kamu hari ini!' },
  { mood: 'wink', emoji: '😉', label: 'Kedip', line: 'Hihi, semangat terus ya ngerjain proyeknya!' },
  { mood: 'excited', emoji: '🤩', label: 'Semangat', line: 'Yeay! Ayo kita temukan solusi terbaik untuk lingkungan!' },
  { mood: 'surprised', emoji: '😮', label: 'Kaget', line: 'Wah, serius nih? Keren banget idenya!' },
  { mood: 'sleepy', emoji: '😴', label: 'Ngantuk', line: 'Hoaaam... aku istirahat sebentar ya, panggil aja kalau butuh!' },
];

export function RanahMascot() {
  const [mood, setMood] = useState<MascotMood>('happy');
  const [message, setMessage] = useState<string>('Halo! Seret aku ke mana aja, atau klik tombol Usil & Ngomong~');
  const [showBubble, setShowBubble] = useState<boolean>(true);
  const [showMenu, setShowMenu] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [followCursor, setFollowCursor] = useState<boolean>(false);
  const [minimized, setMinimized] = useState<boolean>(false);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isEating, setIsEating] = useState<boolean>(false);
  const [nibbledChars, setNibbledChars] = useState<string[]>([]);
  const [mouthOpen, setMouthOpen] = useState<boolean>(false);
  const [bounce, setBounce] = useState<boolean>(false);
  const [listeningToUser, setListeningToUser] = useState<boolean>(false);
  const [tunasQuery, setTunasQuery] = useState<string>('');
  const [tunasConvId, setTunasConvId] = useState<string>('');
  const tunasListenRef = useRef<ListeningSession | null>(null);

  // User-resizable scale (0.65x to 1.8x)
  const [scale, setScale] = useState<number>(() => {
    try {
      const s = Number(localStorage.getItem(SCALE_KEY));
      return s >= 0.65 && s <= 1.85 ? s : 1.0;
    } catch {
      return 1.0;
    }
  });

  // Free drag-and-drop position anywhere on screen
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const raw = localStorage.getItem(POS_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (typeof p.x === 'number' && typeof p.y === 'number') return p;
      return null;
    } catch {
      return null;
    }
  });

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dockExpanded, setDockExpanded] = useState<boolean>(false);
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number; moved: boolean } | null>(null);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const mascotRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef<boolean>(false);
  const clickIdxRef = useRef(0);
  const idleTimerRef = useRef<number | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);

  const showTimedBubble = (text: string, duration = 6500) => {
    setMessage(text);
    setShowBubble(true);
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => setShowBubble(false), duration);
  };

  const triggerSpeak = (text: string, targetMood: MascotMood) => {
    setMood(targetMood);
    setBounce(true);
    window.setTimeout(() => setBounce(false), 450);
    showTimedBubble(text, 7000);
    if (soundEnabled) {
      playMascotSound(targetMood);
      speakIndonesian(text, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
  };

  const handleAskTunas = async (question: string) => {
    const q = question.trim();
    if (!q) return;
    setTunasQuery('');
    setMood('thinking');
    showTimedBubble(`Hmm, "${q}"... aku pikirkan sebentar ya!`, 8000);
    if (soundEnabled) playMascotSound('thinking');

    try {
      let cid = tunasConvId;
      if (!cid) {
        const created = await api.createConversation('Obrolan dengan Tunas');
        cid = created.id;
        setTunasConvId(cid);
      }
      const reply = await api.sendMessage(cid, q);
      const spoken = stripMarkdownForSpeech(reply.content || 'Maaf aku belum paham.', 260);
      triggerSpeak(spoken, 'excited');
    } catch {
      triggerSpeak('Maaf ya, koneksiku lagi agak macet. Coba tanya lagi sebentar lagi!', 'surprised');
    }
  };

  const toggleTunasVoiceChat = () => {
    if (listeningToUser) {
      tunasListenRef.current?.stop();
      setListeningToUser(false);
      return;
    }
    setListeningToUser(true);
    setMood('curious');
    showTimedBubble('Aku dengerin nih! Ngomong aja ya...', 10000);
    if (soundEnabled) playMascotSound('curious');

    tunasListenRef.current = startIndonesianListening({
      onInterim: (txt) => {
        setMessage(`🎤 "${txt}"`);
        setShowBubble(true);
      },
      onFinal: (txt) => {
        setListeningToUser(false);
        handleAskTunas(txt);
      },
      onError: (err) => {
        setListeningToUser(false);
        showTimedBubble(err, 5000);
      },
      onEnd: () => setListeningToUser(false),
    });
  };

  const adjustScale = (delta: number) => {
    setScale((prev) => {
      const next = Math.round(Math.min(1.8, Math.max(0.65, prev + delta)) * 100) / 100;
      localStorage.setItem(SCALE_KEY, String(next));
      return next;
    });
    if (soundEnabled) playMascotSound('curious');
  };

  // Playful "Usil: Makan Teks" prank!
  const handleEatTextPrank = () => {
    if (isEating) return;
    const candidates = Array.from(
      document.querySelectorAll('main h1, main h2, main h3, main p, main button')
    ).filter((el) => {
      const txt = (el.textContent || '').trim();
      const rect = el.getBoundingClientRect();
      return (
        txt.length >= 6 &&
        txt.length <= 90 &&
        rect.width > 40 &&
        rect.top > 60 &&
        rect.bottom < window.innerHeight - 80
      );
    }) as HTMLElement[];

    const target = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : null;

    const sampleWord = target
      ? (target.textContent || 'RANAH').trim().split(/\s+/).slice(0, 2).join(' ')
      : 'teks kamu';

    // Glide Tunas right next to the target text!
    if (target) {
      const rect = target.getBoundingClientRect();
      const tx = Math.min(window.innerWidth - 110, Math.max(20, rect.left + Math.min(rect.width / 2, 120)));
      const ty = Math.min(window.innerHeight - 140, Math.max(30, rect.top - 10));
      setFollowCursor(false);
      setPos({ x: tx, y: ty });

      // Temporarily wiggle & nibble-fade the text, then restore cleanly after 2.8s!
      const prevTransition = target.style.transition;
      const prevOpacity = target.style.opacity;
      const prevTransform = target.style.transform;
      target.style.transition = 'all 0.35s ease';
      target.style.transform = 'scale(0.94) rotate(-1.5deg)';
      target.style.opacity = '0.28';

      window.setTimeout(() => {
        target.style.transform = prevTransform;
        target.style.opacity = prevOpacity;
        window.setTimeout(() => {
          target.style.transition = prevTransition;
        }, 350);
      }, 2800);
    }

    setIsEating(true);
    setMood('excited');
    setNibbledChars(sampleWord.slice(0, 6).split(''));
    showTimedBubble(`Nyam nyam nyam! Aku makan "${sampleWord}"! Hehehe~`, 5000);

    if (soundEnabled) {
      playChompSound();
      window.setTimeout(() => {
        speakIndonesian(
          `Nyam nyam nyam! Hihi, enak banget teks ${sampleWord}! Bercanda kok, aku balikin lagi ya!`,
          {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          }
        );
      }, 480);
    }

    window.setTimeout(() => {
      setIsEating(false);
      setNibbledChars([]);
      setMood('wink');
    }, 2600);
  };

  // Animate mouth when speaking OR eating
  useEffect(() => {
    if (!isSpeaking && !isEating) {
      setMouthOpen(false);
      return;
    }
    const id = window.setInterval(() => setMouthOpen((o) => !o), isEating ? 110 : 140);
    return () => window.clearInterval(id);
  }, [isSpeaking, isEating]);

  // Natural blinking
  useEffect(() => {
    const interval = window.setInterval(() => {
      setIsBlinking(true);
      window.setTimeout(() => setIsBlinking(false), 150);
    }, 3800);
    return () => window.clearInterval(interval);
  }, []);

  // Dragging handlers (freely move Tunas anywhere on screen!)
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const rect = mascotRef.current?.getBoundingClientRect();
    if (!rect) return;
    setFollowCursor(false);
    setIsDragging(true);
    dragStartRef.current = {
      px: e.clientX,
      py: e.clientY,
      ox: rect.left,
      oy: rect.top,
      moved: false,
    };
  };

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      const ds = dragStartRef.current;
      if (!ds) return;
      const dx = e.clientX - ds.px;
      const dy = e.clientY - ds.py;
      if (Math.hypot(dx, dy) > 6) ds.moved = true;
      const nx = Math.min(window.innerWidth - 70, Math.max(8, ds.ox + dx));
      const ny = Math.min(window.innerHeight - 90, Math.max(8, ds.oy + dy));
      setPos({ x: nx, y: ny });
    };
    const onUp = () => {
      setIsDragging(false);
      if (dragStartRef.current?.moved && pos) {
        localStorage.setItem(POS_KEY, JSON.stringify(pos));
        showTimedBubble('Yeay! Aku pindah ke sini ya~', 3000);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isDragging, pos]);

  // Eye tracking + optional follow cursor + idle sleepiness
  useEffect(() => {
    const resetIdle = () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      setMood((prev) => {
        if (prev === 'sleepy') {
          showTimedBubble('Eh! Aku bangun kok, ada yang bisa kubantu?', 4000);
          return 'surprised';
        }
        return prev;
      });
      idleTimerRef.current = window.setTimeout(() => {
        setMood('sleepy');
        showTimedBubble('Zzz... aku istirahat sebentar ya~', 4500);
      }, 38000);
    };

    const onMove = (e: MouseEvent) => {
      resetIdle();
      const reduced = document.documentElement.getAttribute('data-reduced-motion') === 'true';
      if (reduced) return;

      if (mascotRef.current) {
        const rect = mascotRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const angle = Math.atan2(dy, dx);
        const dist = Math.min(4.2, Math.hypot(dx, dy) / 55);
        setEyeOffset({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist });
      }

      if (followCursor && !isHoveredRef.current && !showMenu && !isDragging && !isEating) {
        const nx = Math.min(window.innerWidth - 110, Math.max(24, e.clientX + 44));
        const ny = Math.min(window.innerHeight - 130, Math.max(24, e.clientY + 34));
        setPos({ x: nx, y: ny });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && followCursor) {
        setFollowCursor(false);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('keydown', onKeyDown);
    resetIdle();
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('keydown', onKeyDown);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [followCursor, showMenu, isDragging, isEating]);

  // Listen to RANAH app events
  useEffect(() => {
    const onMascotEvent = (e: Event) => {
      const detail = (e as CustomEvent<MascotEventDetail>).detail;
      if (!detail) return;
      setMood(detail.mood);
      setBounce(true);
      window.setTimeout(() => setBounce(false), 450);
      if (detail.message) showTimedBubble(detail.message, 6500);
      if (soundEnabled) {
        playMascotSound(detail.mood);
        if (detail.speak && detail.message) {
          speakIndonesian(detail.message, {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        }
      }
    };
    window.addEventListener('ranah-mascot', onMascotEvent);
    return () => window.removeEventListener('ranah-mascot', onMascotEvent);
  }, [soundEnabled]);

  const handleClickMascot = () => {
    // Ignore click if user just finished dragging Tunas
    if (dragStartRef.current?.moved) return;
    const item = FUN_INTERACTIONS[clickIdxRef.current % FUN_INTERACTIONS.length];
    clickIdxRef.current += 1;
    triggerSpeak(item.text, item.mood);
  };

  if (minimized) {
    return (
      <button
        onClick={() => {
          setMinimized(false);
          triggerSpeak('Hai lagi! Tunas siap menemani!', 'happy');
        }}
        aria-label="Tampilkan maskot Tunas"
        className="print:hidden fixed bottom-32 md:bottom-5 right-3 md:right-5 z-40 px-3.5 py-2.5 rounded-full bg-[#E7EDE5] hover:bg-[#354F3D] text-[#354F3D] hover:text-white border border-[#79947B] shadow-md flex items-center gap-1.5 text-xs font-semibold transition"
      >
        <Sparkles className="w-4 h-4" />
        Panggil Tunas
      </button>
    );
  }

  const mascotStyle: React.CSSProperties = pos
    ? {
        position: 'fixed',
        left: pos.x,
        top: pos.y,
        transition: isDragging
          ? 'none'
          : 'left 0.42s cubic-bezier(0.22, 1, 0.36, 1), top 0.42s cubic-bezier(0.22, 1, 0.36, 1)',
      }
    : {
        position: 'fixed',
        right: 18,
        bottom: typeof window !== 'undefined' && window.innerWidth < 768 ? 184 : 78,
      };

  const charW = Math.round(78 * scale);
  const charH = Math.round(86 * scale);

  return (
    <div className="print:hidden">
      {/* Dock Kontrol Tunas — aman di atas composer saat di HP, pojok kanan bawah saat di desktop */}
      {!dockExpanded ? (
        <div className="fixed bottom-32 md:bottom-4 right-3 md:right-4 z-40 flex items-center gap-1 bg-white/95 backdrop-blur border border-[#E9E3D8] rounded-full p-1 shadow-md text-xs">
          <button
            onClick={toggleTunasVoiceChat}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
              listeningToUser
                ? 'bg-[#B96D61] text-white animate-pulse'
                : 'bg-[#354F3D] hover:bg-[#2A4031] text-white'
            }`}
            title={listeningToUser ? 'Berhenti mendengarkan' : 'Tanya Tunas pakai suara'}
            aria-label="Tanya Tunas pakai suara"
          >
            {listeningToUser ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setDockExpanded(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E7EDE5] hover:bg-[#DCE5D9] text-[#354F3D] font-semibold transition"
            title="Buka menu kontrol Tunas"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tunas</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="fixed bottom-32 md:bottom-4 right-3 md:right-4 z-40 flex flex-wrap items-center gap-1 bg-white/95 backdrop-blur border border-[#E9E3D8] rounded-2xl px-2.5 py-1.5 shadow-lg text-xs max-w-[calc(100vw-1.5rem)]">
          <button
            onClick={toggleTunasVoiceChat}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition ${
              listeningToUser
                ? 'bg-[#B96D61] text-white animate-pulse'
                : 'bg-[#354F3D] hover:bg-[#2A4031] text-white'
            }`}
            title="Ngobrol langsung dengan Tunas pakai suara!"
          >
            {listeningToUser ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {listeningToUser ? 'Dengerin...' : 'Tanya Suara'}
          </button>

          <button
            onClick={handleClickMascot}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#E7EDE5] hover:bg-[#DCE5D9] text-[#354F3D] font-semibold transition"
            title="Sapa Tunas"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Sapa
          </button>

          <button
            onClick={handleEatTextPrank}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D8B98A]/35 hover:bg-[#D8B98A]/60 text-[#6B4E23] font-semibold transition"
            title="Biar Tunas usil makan teks di layar!"
          >
            <Cookie className="w-3.5 h-3.5" />
            Usil
          </button>

          <button
            onClick={() => setShowMenu((m) => !m)}
            className={`px-2 py-1 rounded-full font-medium transition ${
              showMenu ? 'bg-[#E7EDE5] text-[#354F3D]' : 'text-[#4E5E53] hover:bg-[#F8F7F2]'
            }`}
            title="Pilih ekspresi Tunas"
          >
            Ekspresi
          </button>

          <div className="flex items-center border-l border-[#E9E3D8] pl-1 gap-0.5">
            <button
              onClick={() => adjustScale(-0.18)}
              aria-label="Perkecil maskot Tunas"
              title="Perkecil Tunas"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#4E5E53] hover:bg-[#E7EDE5]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => adjustScale(0.18)}
              aria-label="Perbesar maskot Tunas"
              title="Perbesar Tunas"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#4E5E53] hover:bg-[#E7EDE5]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => {
              const next = !followCursor;
              setFollowCursor(next);
              triggerSpeak(
                next
                  ? 'Asik! Sekarang aku ikutin kursor kamu!'
                  : 'Oke, kamu bisa seret aku bebas ke mana aja!',
                next ? 'excited' : 'happy'
              );
            }}
            aria-label="Toggle ikuti kursor"
            title={followCursor ? 'Hentikan ikuti kursor' : 'Ikuti kursor'}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
              followCursor ? 'bg-[#354F3D] text-white' : 'bg-[#F8F7F2] text-[#4E5E53] hover:bg-[#E7EDE5]'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                playMascotSound('happy');
                speakIndonesian('Suara Tunas sudah aktif! Halo!', {
                  onStart: () => setIsSpeaking(true),
                  onEnd: () => setIsSpeaking(false),
                });
              } else if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                setIsSpeaking(false);
              }
            }}
            aria-label={soundEnabled ? 'Matikan suara' : 'Aktifkan suara'}
            title={soundEnabled ? 'Suara Aktif' : 'Suara Mati'}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
              soundEnabled ? 'bg-[#E7EDE5] text-[#354F3D]' : 'bg-[#F8F7F2] text-[#7A877D]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => {
              setDockExpanded(false);
              setShowMenu(false);
            }}
            aria-label="Kecilkan panel kontrol Tunas"
            title="Kecilkan panel"
            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full bg-[#F8F7F2] hover:bg-[#E7EDE5] text-[#4E5E53] font-medium transition"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => {
              setMinimized(true);
              setDockExpanded(false);
              setShowMenu(false);
            }}
            aria-label="Sembunyikan Tunas"
            title="Sembunyikan Tunas"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#7A877D] hover:bg-[#F8F7F2]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Expression Picker & Quick Direct Chat with Tunas Popover */}
      {showMenu && (
        <div className="fixed bottom-44 md:bottom-16 right-3 md:right-4 z-50 bg-white border border-[#E9E3D8] rounded-2xl shadow-lg p-3 space-y-2.5 w-[285px]">
          <div className="text-[11px] font-bold text-[#354F3D]">Ngobrol Langsung dengan Tunas</div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={tunasQuery}
              onChange={(e) => setTunasQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && tunasQuery.trim()) {
                  handleAskTunas(tunasQuery);
                  setShowMenu(false);
                }
              }}
              placeholder="Tanya Tunas apa saja..."
              className="flex-1 text-xs px-2.5 py-1.5 rounded-xl border border-[#E9E3D8] bg-[#F8F7F2]"
            />
            <button
              onClick={() => {
                if (tunasQuery.trim()) {
                  handleAskTunas(tunasQuery);
                  setShowMenu(false);
                }
              }}
              className="w-8 h-8 rounded-xl bg-[#354F3D] text-white flex items-center justify-center shrink-0"
              aria-label="Kirim ke Tunas"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#F1ECE2]">
            {MOOD_BUTTONS.map((b) => (
              <button
                key={b.mood}
                onClick={() => {
                  triggerSpeak(b.line, b.mood);
                  setShowMenu(false);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-xs font-medium text-[#223026] transition"
              >
                {b.emoji} {b.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Draggable & Resizable Living Mascot Body */}
      <div
        ref={mascotRef}
        style={mascotStyle}
        onPointerDown={handlePointerDown}
        onMouseEnter={() => {
          isHoveredRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
        }}
        className={`z-40 flex flex-col items-end select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {showBubble && message && (
          <div
            role="status"
            aria-live="polite"
            className="mb-1.5 max-w-[235px] bg-white border border-[#E9E3D8] shadow-md rounded-2xl rounded-br-sm px-3 py-2 text-xs text-[#223026] leading-relaxed"
          >
            <div className="flex items-start justify-between gap-2">
              <span>{message}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowBubble(false);
                }}
                aria-label="Tutup pesan"
                className="text-[#7A877D] hover:text-[#223026] shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {/* Flying nibbled letter crumbs when Tunas eats text! */}
        {isEating && nibbledChars.length > 0 && (
          <div className="flex gap-1 mb-0.5 text-xs font-bold text-[#354F3D] animate-bounce">
            {nibbledChars.map((ch, idx) => (
              <span key={idx} className="px-1 bg-[#D8B98A]/40 rounded">
                {ch}
              </span>
            ))}
          </div>
        )}

        <button
          onClick={handleClickMascot}
          style={{ width: charW, height: charH }}
          aria-label="Sapa atau seret maskot Tunas RANAH AI"
          title="Klik untuk ngomong, atau seret untuk memindahkan Tunas!"
          className={`flex items-center justify-center transition-transform duration-200 ${
            bounce ? '-translate-y-2.5 scale-105' : ''
          }`}
        >
          <svg
            viewBox="0 0 100 110"
            className="w-full h-full drop-shadow-md overflow-visible"
            style={{
              transform: `rotate(${isEating ? (mouthOpen ? -6 : 6) : eyeOffset.x * 1.3}deg)`,
              transition: 'transform 0.12s ease-out',
            }}
          >
            <ellipse cx="50" cy="103" rx="26" ry="5" fill="#354F3D" fillOpacity="0.14" />

            {/* Sprouting Leaf */}
            <g
              style={{
                transformOrigin: '50px 28px',
                transform: mood === 'thinking' || mood === 'excited' || isSpeaking || isEating ? 'rotate(9deg)' : 'rotate(0deg)',
                transition: 'transform 0.25s ease',
              }}
            >
              <path d="M50 28 Q50 14 58 8" stroke="#354F3D" strokeWidth="3" strokeLinecap="round" fill="none" />
              <path d="M58 8 C70 6, 74 18, 60 22 C54 20, 52 13, 58 8 Z" fill="#79947B" stroke="#354F3D" strokeWidth="2" />
              <path d="M49 20 C38 14, 32 22, 42 27 C47 26, 49 23, 49 20 Z" fill="#A5C0A7" stroke="#354F3D" strokeWidth="1.8" />
            </g>

            {/* Body */}
            <path
              d="M50 26 C74 26, 86 44, 84 68 C82 88, 68 97, 50 97 C32 97, 18 88, 16 68 C14 44, 26 26, 50 26 Z"
              fill="#E7EDE5"
              stroke="#354F3D"
              strokeWidth="3"
            />
            <ellipse cx="50" cy="76" rx="22" ry="14" fill="#F8F7F2" fillOpacity="0.85" />

            {/* Cheeks */}
            <ellipse cx="29" cy="65" rx="6.5" ry="4" fill="#B96D61" fillOpacity={isEating || mood === 'wink' || mood === 'excited' ? 0.6 : 0.35} />
            <ellipse cx="71" cy="65" rx="6.5" ry="4" fill="#B96D61" fillOpacity={isEating || mood === 'wink' || mood === 'excited' ? 0.6 : 0.35} />

            {/* Eyes */}
            {mood === 'sleepy' ? (
              <g stroke="#223026" strokeWidth="2.8" strokeLinecap="round" fill="none">
                <path d="M31 56 Q37 61 43 56" />
                <path d="M57 56 Q63 61 69 56" />
                <text x="76" y="34" fontSize="11" fontWeight="700" fill="#71899B" stroke="none">zZ</text>
              </g>
            ) : isBlinking ? (
              <g stroke="#223026" strokeWidth="2.8" strokeLinecap="round" fill="none">
                <path d="M32 56 L42 56" />
                <path d="M58 56 L68 56" />
              </g>
            ) : mood === 'wink' ? (
              <g>
                <circle cx="37" cy="55" r="6.5" fill="#223026" />
                <circle cx={37 + eyeOffset.x * 0.5} cy={55 + eyeOffset.y * 0.5} r="2.3" fill="#FFFFFF" />
                <path d="M57 56 Q63 50 69 56" stroke="#223026" strokeWidth="3" strokeLinecap="round" fill="none" />
              </g>
            ) : mood === 'excited' || mood === 'proud' ? (
              <g>
                <circle cx="37" cy="54" r="7" fill="#223026" />
                <circle cx={35 + eyeOffset.x * 0.45} cy={52 + eyeOffset.y * 0.45} r="2.6" fill="#FFFFFF" />
                <circle cx="39.5" cy="56.5" r="1.2" fill="#FFFFFF" />
                <circle cx="63" cy="54" r="7" fill="#223026" />
                <circle cx={61 + eyeOffset.x * 0.45} cy={52 + eyeOffset.y * 0.45} r="2.6" fill="#FFFFFF" />
                <circle cx="65.5" cy="56.5" r="1.2" fill="#FFFFFF" />
                <text x="77" y="40" fontSize="12" fill="#D8B98A">✦</text>
              </g>
            ) : (
              <g>
                <circle cx="37" cy="55" r={mood === 'surprised' ? 7.5 : 6.5} fill="#223026" />
                <circle
                  cx={37 + eyeOffset.x * 0.65}
                  cy={55 + (mood === 'thinking' ? -2.2 : eyeOffset.y * 0.65)}
                  r="2.4"
                  fill="#FFFFFF"
                />
                <circle cx="63" cy="55" r={mood === 'surprised' ? 7.5 : 6.5} fill="#223026" />
                <circle
                  cx={63 + eyeOffset.x * 0.65}
                  cy={55 + (mood === 'thinking' ? -2.2 : eyeOffset.y * 0.65)}
                  r="2.4"
                  fill="#FFFFFF"
                />
              </g>
            )}

            {/* Animated Chomp / Speaking / Mood Mouth */}
            {(isEating || isSpeaking) && mouthOpen ? (
              <ellipse
                cx="50"
                cy="70"
                rx={isEating ? 9.5 : 6.5}
                ry={isEating ? 7.5 : 5.5}
                fill="#B96D61"
                stroke="#223026"
                strokeWidth="2.2"
              />
            ) : mood === 'surprised' ? (
              <ellipse cx="50" cy="69" rx="4" ry="5" fill="#B96D61" stroke="#223026" strokeWidth="2" />
            ) : mood === 'thinking' ? (
              <path d="M44 69 Q50 67 56 70" stroke="#223026" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            ) : mood === 'sleepy' ? (
              <circle cx="50" cy="69" r="2.8" fill="#223026" />
            ) : mood === 'excited' || mood === 'proud' ? (
              <path d="M41 66 Q50 77 59 66 Z" fill="#B96D61" stroke="#223026" strokeWidth="2.2" strokeLinejoin="round" />
            ) : (
              <path d="M43 66 Q50 73 57 66" stroke="#223026" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            )}

            {/* Hands */}
            <path d="M18 68 Q12 72 17 78" stroke="#354F3D" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M82 68 Q88 72 83 78" stroke="#354F3D" strokeWidth="3" strokeLinecap="round" fill="none" />
          </svg>
        </button>
      </div>
    </div>
  );
}
