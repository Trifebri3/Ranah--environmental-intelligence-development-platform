/**
 * Tampilan Mode Publik RANAH (ala ChatGPT Guest Mode).
 * Pengunjung bisa langsung mencoba ngobrol dengan RANAH AI secara terbatas (kuota 5 chat),
 * wajib menyetujui Syarat & Ketentuan + Kebijakan Privasi, fitur lanjutan dikunci,
 * dan bisa Masuk dengan Google kapan saja untuk membuka RANAH Full Workspace.
 */
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Send,
  Lock,
  ShieldCheck,
  FileText,
  Sparkles,
  Mic,
  MicOff,
  BookOpen,
  X,
  CheckCircle2,
  GitFork,
  Compass,
  FolderKanban,
  Upload,
} from 'lucide-react';
import { api } from '../../services/api';
import { RanahLogo } from '../../components/shared/RanahLogo';
import { startIndonesianListening, ListeningSession } from '../../utils/voice';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  provider?: string;
  role?: string;
}

interface PublicMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: any[];
  followUps?: string[];
  hasLockedVisual?: boolean;
}

interface Props {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

const GUEST_ID_KEY = 'ranah_public_guest_id';

function getOrCreateGuestId(): string {
  try {
    let id = localStorage.getItem(GUEST_ID_KEY);
    if (!id) {
      id = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(GUEST_ID_KEY, id);
    }
    return id;
  } catch {
    return `guest_${Date.now().toString(36)}`;
  }
}

const STARTER_PROMPTS = [
  {
    title: 'Masalah banjir wilayah',
    prompt: 'Apa penyebab utama banjir berulang di kawasan DAS perkotaan dan langkah mitigasinya?',
  },
  {
    title: 'Energi surya desa',
    prompt: 'Bagaimana potensi PLTS komunal untuk desa dan tantangan pemeliharaannya?',
  },
  {
    title: 'Pertanian regeneratif',
    prompt: 'Jelaskan apa itu pertanian regeneratif dan manfaatnya bagi kesuburan tanah serta iklim.',
  },
  {
    title: 'Konservasi mangrove',
    prompt: 'Mengapa restorasi mangrove penting untuk melindungi masyarakat pesisir dari abrasi?',
  },
];

const LOCKED_FEATURES = [
  { icon: GitFork, label: 'Peta Sistem & DPSIR' },
  { icon: Compass, label: 'Simulasi 5 Tahun' },
  { icon: Upload, label: 'Unggah PDF & CSV' },
  { icon: FolderKanban, label: 'Proyek & Ekspor TOR/PDF' },
];

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function PublicChatExperience({ onAuthenticated }: Props) {
  const [guestId] = useState<string>(getOrCreateGuestId);
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Kuota & Persetujuan Terms
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsChecked, setTermsChecked] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [pendingTextAfterConsent, setPendingTextAfterConsent] = useState<string | null>(null);
  const [quota, setQuota] = useState({ used: 0, limit: 5, remaining: 5 });

  // Google Sign-In Modal
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginReason, setLoginReason] = useState<string | null>(null);
  const [googleConfig, setGoogleConfig] = useState<{ google_client_id: string; google_oauth_configured: boolean }>({
    google_client_id: '',
    google_oauth_configured: false,
  });
  const [demoEmail, setDemoEmail] = useState('');
  const [demoName, setDemoName] = useState('');
  const [showCustomEmail, setShowCustomEmail] = useState(false);
  const [loginTermsOk, setLoginTermsOk] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  // Voice input
  const [listening, setListening] = useState(false);
  const listenRef = useRef<ListeningSession | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getAuthConfig()
      .then((cfg) => {
        setGoogleConfig({
          google_client_id: cfg.google_client_id || '',
          google_oauth_configured: cfg.google_oauth_configured,
        });
        setQuota((q) => ({ ...q, limit: cfg.guest_chat_limit || 5, remaining: Math.max(0, (cfg.guest_chat_limit || 5) - q.used) }));
      })
      .catch(() => {});

    api.getGuestStatus(guestId)
      .then((st) => {
        setTermsAccepted(st.terms_accepted);
        setTermsChecked(st.terms_accepted);
        setQuota({ used: st.used, limit: st.limit, remaining: st.remaining });
      })
      .catch(() => {});
  }, [guestId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  // Render tombol Google Identity Services asli jika GOOGLE_CLIENT_ID terpasang di .env
  useEffect(() => {
    if (!showLoginModal || !googleConfig.google_oauth_configured || !googleConfig.google_client_id) return;

    const renderGsi = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id || !googleBtnRef.current) return;
      g.accounts.id.initialize({
        client_id: googleConfig.google_client_id,
        callback: async (response: { credential: string }) => {
          setLoggingIn(true);
          setLoginErr(null);
          try {
            const res = await api.googleSignIn({
              credential: response.credential,
              terms_accepted: true,
            });
            onAuthenticated(res.token, res.user);
          } catch (err: any) {
            setLoginErr(err?.message || 'Gagal masuk dengan Google.');
          } finally {
            setLoggingIn(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      g.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'continue_with',
        shape: 'pill',
      });
    };

    if ((window as any).google?.accounts?.id) {
      renderGsi();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGsi;
    document.head.appendChild(script);
  }, [showLoginModal, googleConfig, onAuthenticated]);

  const openLoginWithReason = (reason?: string) => {
    setLoginReason(reason || null);
    setLoginErr(null);
    setShowLoginModal(true);
  };

  const handleConfirmTerms = async () => {
    if (!termsChecked) return;
    try {
      const st = await api.acceptGuestConsent(guestId, true);
      setTermsAccepted(true);
      setQuota({ used: st.used, limit: st.limit, remaining: st.remaining });
      setShowTermsModal(false);
      if (pendingTextAfterConsent) {
        const text = pendingTextAfterConsent;
        setPendingTextAfterConsent(null);
        void executeSend(text, true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan persetujuan.');
    }
  };

  const executeSend = async (rawText: string, consentOverride = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    if (!termsAccepted && !consentOverride) {
      setPendingTextAfterConsent(trimmed);
      setShowTermsModal(true);
      return;
    }

    if (quota.remaining <= 0) {
      openLoginWithReason('Kuota 5 chat gratis Mode Publik sudah habis. Masuk dengan Google untuk lanjut tanpa batas!');
      return;
    }

    setErrorMsg(null);
    setInput('');
    const userMsg: PublicMessage = { id: `u-${Date.now()}`, role: 'user', content: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await api.publicGuestChat({
        guest_id: guestId,
        content: trimmed,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
      });
      setQuota(res.guest_quota);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          citations: res.citations,
          followUps: res.follow_up_suggestions,
          hasLockedVisual: res.has_locked_visual,
        },
      ]);
    } catch (err: any) {
      const msg = err?.message || 'Gagal mengirim pesan.';
      setErrorMsg(msg);
      if (msg.toLowerCase().includes('habis')) {
        setQuota((q) => ({ ...q, remaining: 0, used: q.limit }));
        openLoginWithReason(msg);
      }
    } finally {
      setSending(false);
    }
  };

  const handleDemoGoogleLogin = async (emailVal?: string, nameVal?: string) => {
    const email = (emailVal ?? demoEmail).trim();
    const name = (nameVal ?? demoName).trim() || email.split('@')[0];
    if (!loginTermsOk) {
      setLoginErr('Centang persetujuan Syarat & Ketentuan terlebih dahulu.');
      return;
    }
    if (!email || !email.includes('@')) {
      setLoginErr('Masukkan alamat email Google yang valid (mis. nama@gmail.com).');
      return;
    }
    setLoggingIn(true);
    setLoginErr(null);
    try {
      const res = await api.googleSignIn({
        demo_email: email,
        demo_name: name,
        terms_accepted: true,
      });
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
      setLoginErr(err?.message || 'Gagal masuk dengan akun Google.');
    } finally {
      setLoggingIn(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      listenRef.current?.stop();
      setListening(false);
      return;
    }
    setListening(true);
    listenRef.current = startIndonesianListening({
      onInterim: (t) => setInput(t),
      onFinal: (t) => {
        setInput(t);
        setListening(false);
        void executeSend(t);
      },
      onEnd: () => setListening(false),
    });
  };

  const isQuotaOut = quota.remaining <= 0;

  return (
    <div className="min-h-screen bg-[#F8F7F2] text-[#223026] flex flex-col">
      {/* Top Bar ala ChatGPT Public */}
      <header className="sticky top-0 z-30 bg-[#F8F7F2]/90 backdrop-blur border-b border-[#E9E3D8] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <RanahLogo size={32} />
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-heading font-extrabold text-base text-[#223026]">RANAH</span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E7EDE5] text-[#354F3D] text-[11px] font-semibold">
                Mode Publik
              </span>
            </div>
            <p className="text-[11px] text-[#6E7C72] hidden sm:block">
              Environmental Intelligence Buddy
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
              isQuotaOut
                ? 'bg-[#B96D61]/15 text-[#8A4439] border-[#B96D61]/30'
                : 'bg-white text-[#354F3D] border-[#E9E3D8]'
            }`}
            title="Batas percakapan gratis sebelum masuk akun Google"
          >
            Sisa {quota.remaining}/{quota.limit} chat
          </span>

          <button
            onClick={() => setShowTermsModal(true)}
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs text-[#4E5E53] hover:bg-white border border-transparent hover:border-[#E9E3D8] transition"
          >
            <FileText className="w-3.5 h-3.5" />
            Syarat & Privasi
          </button>

          <button
            onClick={() => openLoginWithReason()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white hover:bg-[#E7EDE5]/70 border border-[#D8D3C8] text-[#223026] text-xs font-semibold shadow-sm transition"
          >
            <GoogleIcon />
            <span>Masuk dengan Google</span>
          </button>
        </div>
      </header>

      {/* Main Centered Chat Area */}
      <main className="flex-1 flex flex-col max-w-3xl w-full mx-auto px-4 pt-6 pb-28">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E7EDE5] text-[#354F3D] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Coba RANAH AI Gratis · Tanpa Ribet
            </div>

            <div className="space-y-2 max-w-xl">
              <h1 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#223026] tracking-tight">
                Apa isu lingkungan yang ingin kita pahami hari ini?
              </h1>
              <p className="text-sm text-[#5A6A5F] leading-relaxed">
                Tanyakan soal iklim, banjir, energi surya desa, sampah, atau konservasi.
                Di Mode Publik Anda mendapat <strong>{quota.limit} percakapan gratis</strong>. Masuk dengan Google untuk membuka Peta Sistem, Simulasi 5 Tahun, &amp; Project Workspace.
              </p>
            </div>

            {/* Starter Prompt Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl text-left">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  onClick={() => void executeSend(item.prompt)}
                  className="p-3.5 rounded-2xl bg-white hover:bg-[#E7EDE5]/50 border border-[#E9E3D8] hover:border-[#79947B] transition text-left space-y-1 shadow-xs"
                >
                  <p className="text-xs font-bold text-[#354F3D]">{item.title}</p>
                  <p className="text-xs text-[#5A6A5F] line-clamp-2">{item.prompt}</p>
                </button>
              ))}
            </div>

            {/* Locked Features Preview Bar */}
            <div className="w-full max-w-2xl pt-2">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#7A877D] mb-2">
                Fitur Lengkap (Terkunci di Mode Publik — Gratis setelah Login Google)
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {LOCKED_FEATURES.map((f) => {
                  const Icon = f.icon;
                  return (
                    <button
                      key={f.label}
                      onClick={() => openLoginWithReason(`Masuk dengan Google untuk membuka fitur "${f.label}" dan kuota chat tanpa batas.`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 hover:bg-white border border-dashed border-[#C9C2B5] text-xs text-[#607064] hover:text-[#354F3D] transition"
                    >
                      <Lock className="w-3 h-3 text-[#9A6F2E]" />
                      <Icon className="w-3.5 h-3.5" />
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5 py-2">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[90%] sm:max-w-[85%] rounded-3xl px-4 py-3.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#354F3D] text-white rounded-br-md'
                      : 'bg-white border border-[#E9E3D8] text-[#223026] rounded-bl-md shadow-xs space-y-3'
                  }`}
                >
                  {m.role === 'assistant' ? (
                    <>
                      <div className="flex items-center gap-2 text-xs font-bold text-[#354F3D]">
                        <RanahLogo size={18} />
                        <span>RANAH AI</span>
                      </div>
                      <div className="prose prose-sm max-w-none prose-headings:text-[#223026] prose-p:my-1.5 prose-ul:my-1.5">
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      </div>

                      {m.citations && m.citations.length > 0 && (
                        <div className="pt-2 border-t border-[#F0ECE2] space-y-1">
                          <p className="text-[11px] font-semibold text-[#607064] flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            Sumber Referensi ({m.citations.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {m.citations.map((c: any, idx: number) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-full bg-[#F8F7F2] border border-[#E9E3D8] text-[11px] text-[#4E5E53]"
                              >
                                {c.title || c.source_file || 'Dokumen RANAH'}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {m.hasLockedVisual && (
                        <div className="p-3 rounded-2xl bg-[#F8F7F2] border border-dashed border-[#D8B98A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs text-[#6B4E23]">
                            <Lock className="w-4 h-4 shrink-0" />
                            <span>
                              <strong>Visualisasi Peta Sistem &amp; Simulasi</strong> tersedia setelah masuk dengan Google.
                            </span>
                          </div>
                          <button
                            onClick={() => openLoginWithReason('Masuk dengan Google untuk melihat Peta Sistem interaktif, Simulasi 5 Tahun, dan menyimpan ke Project Workspace.')}
                            className="shrink-0 px-3 py-1.5 rounded-full bg-[#354F3D] text-white text-xs font-semibold hover:bg-[#2a4031]"
                          >
                            Buka dengan Google
                          </button>
                        </div>
                      )}

                      {m.followUps && m.followUps.length > 0 && !isQuotaOut && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.followUps.map((s) => (
                            <button
                              key={s}
                              onClick={() => void executeSend(s)}
                              className="px-2.5 py-1 rounded-full bg-[#E7EDE5]/70 hover:bg-[#E7EDE5] text-[#354F3D] text-xs transition text-left"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <span>{m.content}</span>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-white border border-[#E9E3D8] rounded-3xl px-4 py-3 text-xs text-[#607064] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#354F3D] animate-pulse" />
                  RANAH sedang menelusuri referensi lingkungan...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </main>

      {/* Sticky Bottom Chat Composer (ala ChatGPT) */}
      <div className="fixed bottom-0 inset-x-0 z-20 bg-gradient-to-t from-[#F8F7F2] via-[#F8F7F2] to-transparent pt-4 pb-3 px-4">
        <div className="max-w-3xl mx-auto space-y-1.5">
          {errorMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-[#B96D61]/15 border border-[#B96D61]/30 text-xs text-[#8A4439]">
              {errorMsg}
            </div>
          )}

          {isQuotaOut ? (
            <div className="bg-white border border-[#D8B98A] rounded-3xl p-4 shadow-md flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <p className="text-sm font-bold text-[#223026]">Kuota {quota.limit} chat Mode Publik sudah habis</p>
                <p className="text-xs text-[#607064]">
                  Masuk dengan Google gratis untuk lanjut mengobrol tanpa batas + akses Peta Sistem, Simulasi, &amp; Proyek.
                </p>
              </div>
              <button
                onClick={() => openLoginWithReason('Lanjutkan percakapan tanpa batas dengan akun Google Anda.')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#354F3D] hover:bg-[#2a4031] text-white text-xs font-semibold shrink-0 transition"
              >
                <GoogleIcon />
                <span>Lanjutkan dengan Google</span>
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#DDD7CB] focus-within:border-[#354F3D] rounded-3xl p-2 shadow-sm flex items-center gap-2 transition">
              <button
                onClick={() => openLoginWithReason('Unggah dokumen PDF/CSV dan analisis data wilayah tersedia setelah masuk dengan Google.')}
                title="Unggah dokumen (Login Google)"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#7A877D] hover:bg-[#F8F7F2] shrink-0"
              >
                <Lock className="w-4 h-4" />
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void executeSend(input);
                  }
                }}
                placeholder="Tanyakan isu lingkungan atau ceritakan kondisi wilayahmu..."
                className="flex-1 bg-transparent text-sm text-[#223026] placeholder:text-[#8B978E] focus:outline-none py-1.5"
              />
              <button
                onClick={toggleMic}
                title="Bicara dengan RANAH"
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition ${
                  listening ? 'bg-[#B96D61] text-white animate-pulse' : 'text-[#4E5E53] hover:bg-[#E7EDE5]'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                onClick={() => void executeSend(input)}
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#354F3D] hover:bg-[#2a4031] disabled:opacity-45 text-white text-xs font-semibold transition shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Kirim
              </button>
            </div>
          )}

          <p className="text-[11px] text-center text-[#7A877D]">
            Dengan menggunakan RANAH, Anda menyetujui{' '}
            <button onClick={() => setShowTermsModal(true)} className="underline hover:text-[#354F3D] font-medium">
              Syarat &amp; Ketentuan
            </button>{' '}
            serta{' '}
            <button onClick={() => setShowTermsModal(true)} className="underline hover:text-[#354F3D] font-medium">
              Kebijakan Privasi
            </button>
            . {termsAccepted && <span className="text-[#354F3D] font-semibold">✓ Disetujui</span>}
          </p>
        </div>
      </div>

      {/* Modal Syarat & Ketentuan + Persetujuan Privasi */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E9E3D8] rounded-3xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#E7EDE5] text-[#354F3D] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-bold text-[#223026]">
                    Syarat, Ketentuan &amp; Persetujuan RANAH
                  </h2>
                  <p className="text-xs text-[#6E7C72]">Mohon baca singkat sebelum memulai percakapan</p>
                </div>
              </div>
              <button
                onClick={() => setShowTermsModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7A877D] hover:bg-[#F8F7F2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#F8F7F2] rounded-2xl p-4 space-y-3 text-xs text-[#3D4C41] leading-relaxed border border-[#E9E3D8]">
              <div>
                <p className="font-bold text-[#223026]">1. Ruang Lingkup Domain Lingkungan &amp; Pembangunan</p>
                <p>RANAH dikhususkan untuk analisis isu lingkungan, iklim, konservasi, energi terbarukan, tata air, dan pembangunan berkelanjutan. Pertanyaan di luar konteks tersebut akan ditolak secara otomatis.</p>
              </div>
              <div>
                <p className="font-bold text-[#223026]">2. Pendamping Keputusan (Human-in-the-Loop)</p>
                <p>Rekomendasi, proyeksi simulasi, dan sitasi RANAH berfungsi sebagai alat bantu analisis berbasis bukti. Keputusan program, anggaran, dan kebijakan tetap menjadi tanggung jawab pengguna dan organisasi.</p>
              </div>
              <div>
                <p className="font-bold text-[#223026]">3. Batasan Mode Publik (Tamu)</p>
                <p>Pengunjung tanpa login mendapat kuota <strong>{quota.limit} percakapan gratis</strong>. Fitur unggah dokumen, Peta Sistem interaktif, Simulasi 5 Tahun, dan ekspor dokumen TOR/Proposal/PDF hanya aktif setelah masuk menggunakan akun Google.</p>
              </div>
              <div>
                <p className="font-bold text-[#223026]">4. Privasi &amp; Keamanan Data</p>
                <p>Jangan memasukkan data rahasia pribadi (NIK, kata sandi, data finansial sensitif) ke dalam percakapan publik. Data akun Google hanya digunakan untuk identifikasi ruang kerja pribadi Anda.</p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none p-2 rounded-xl hover:bg-[#F8F7F2]">
              <input
                type="checkbox"
                checked={termsChecked}
                onChange={(e) => setTermsChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#354F3D] rounded"
              />
              <span className="text-xs text-[#223026]">
                Saya telah membaca dan menyetujui <strong>Syarat &amp; Ketentuan</strong>, <strong>Kebijakan Privasi</strong>, serta batasan penggunaan <strong>RANAH AI</strong>.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setShowTermsModal(false)}
                className="px-4 py-2 rounded-full text-xs font-medium text-[#607064] hover:bg-[#F8F7F2]"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmTerms}
                disabled={!termsChecked}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#354F3D] hover:bg-[#2a4031] disabled:opacity-45 text-white text-xs font-semibold transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                Setuju &amp; Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Masuk dengan Google */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E9E3D8] rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <RanahLogo size={32} />
                <div>
                  <h2 className="font-heading text-base font-bold text-[#223026]">Masuk ke RANAH Workspace</h2>
                  <p className="text-xs text-[#6E7C72]">Buka chat tanpa batas, Peta Sistem, Simulasi &amp; Proyek</p>
                </div>
              </div>
              <button
                onClick={() => setShowLoginModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7A877D] hover:bg-[#F8F7F2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loginReason && (
              <div className="p-3 rounded-2xl bg-[#E7EDE5]/70 border border-[#79947B]/30 text-xs text-[#354F3D]">
                {loginReason}
              </div>
            )}

            {loginErr && (
              <div className="p-3 rounded-2xl bg-[#B96D61]/15 border border-[#B96D61]/30 text-xs text-[#8A4439]">
                {loginErr}
              </div>
            )}

            {googleConfig.google_oauth_configured ? (
              <div className="flex flex-col items-center py-2 space-y-2">
                <div ref={googleBtnRef} />
                <p className="text-[11px] text-[#6E7C72]">Autentikasi resmi Google OAuth2 aktif.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Tombol One-Click Lanjutkan dengan Google */}
                <button
                  onClick={() =>
                    void handleDemoGoogleLogin(
                      demoEmail.trim() || 'trifebriansah@gmail.com',
                      demoName.trim() || 'Tri Febriansah'
                    )
                  }
                  disabled={loggingIn}
                  className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 rounded-full bg-white hover:bg-[#F8F7F2] border border-[#D4CEC2] shadow-sm text-[#223026] text-sm font-semibold transition disabled:opacity-50"
                >
                  <GoogleIcon />
                  <span>{loggingIn ? 'Menghubungkan akun Google...' : 'Lanjutkan dengan Google'}</span>
                </button>

                {/* Pilihan akun cepat 1-klik */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#7A877D] px-1">Pilih akun tersimpan (1-klik):</p>
                  <button
                    onClick={() => void handleDemoGoogleLogin('trifebriansah@gmail.com', 'Tri Febriansah')}
                    disabled={loggingIn}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#F8F7F2] hover:bg-[#E7EDE5]/70 border border-[#E9E3D8] text-left transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#354F3D] text-white flex items-center justify-center text-xs font-bold">
                        TF
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#223026]">Tri Febriansah</p>
                        <p className="text-[11px] text-[#6E7C72]">trifebriansah@gmail.com</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#354F3D]">Masuk →</span>
                  </button>
                </div>

                {/* Opsi pakai akun Google lain (tersembunyi rapi, bisa dibuka kalau perlu) */}
                {!showCustomEmail ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomEmail(true)}
                    className="w-full text-center text-[11px] text-[#607064] hover:text-[#354F3D] underline py-1"
                  >
                    Gunakan akun Google lain
                  </button>
                ) : (
                  <div className="p-3 rounded-2xl bg-[#F8F7F2] border border-[#E9E3D8] space-y-2">
                    <input
                      type="email"
                      value={demoEmail}
                      onChange={(e) => setDemoEmail(e.target.value)}
                      placeholder="nama.anda@gmail.com"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#DDD7CB] text-xs focus:outline-none focus:border-[#354F3D]"
                    />
                    <input
                      type="text"
                      value={demoName}
                      onChange={(e) => setDemoName(e.target.value)}
                      placeholder="Nama tampilan (opsional)"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#DDD7CB] text-xs focus:outline-none focus:border-[#354F3D]"
                    />
                    <button
                      onClick={() => void handleDemoGoogleLogin()}
                      disabled={loggingIn}
                      className="w-full py-2 rounded-full bg-[#354F3D] hover:bg-[#2a4031] text-white text-xs font-semibold transition"
                    >
                      Masuk dengan Email Ini
                    </button>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-[#607064]">
              <input
                type="checkbox"
                checked={loginTermsOk}
                onChange={(e) => setLoginTermsOk(e.target.checked)}
                className="mt-0.5 accent-[#354F3D]"
              />
              <span>
                Saya menyetujui{' '}
                <button
                  type="button"
                  onClick={() => setShowTermsModal(true)}
                  className="underline text-[#354F3D] font-semibold"
                >
                  Syarat &amp; Ketentuan serta Kebijakan Privasi
                </button>{' '}
                RANAH.
              </span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
