/**
 * Ruang kerja percakapan utama RANAH dengan alur 5 tahap (Tab 01 -> 05):
 *   01. Percakapan & Discovery (fokus ngobrol tenang dulu, tanpa visual ganggu)
 *   02. Problem Intelligence (peta DPSIR / Problem Tree & data wilayah layar penuh)
 *   03. Future Intelligence (simulasi 5 tahun & Emerging Issue Radar)
 *   04. Solution Design (Theory of Change & KPI monitoring)
 *   05. Simpan langsung ke Project Workspace
 * Dilengkapi input suara (Voice-to-Text) dan tombol Bacakan (Text-to-Voice).
 */
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Send,
  Plus,
  BookOpen,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Mic,
  MicOff,
  Volume2,
  Square,
  FolderPlus,
  GitFork,
  Compass,
  Lightbulb,
  FolderKanban,
  ArrowRight,
  Sparkles,
  Lock,
  Pencil,
  Check,
} from 'lucide-react';
import { api } from '../../services/api';
import { ChatMessage, ConversationItem, VisualPayload } from '../../types/ranah';
import { SystemsMapCanvas } from '../graphs/SystemsMapCanvas';
import { EChartBox } from '../visualization/EChartBox';
import { RanahLogo } from '../shared/RanahLogo';
import { emitMascotEvent, speakIndonesian } from '../../utils/mascotEvents';
import { pushRanahNotification } from '../../utils/notifications';
import { startIndonesianListening, stripMarkdownForSpeech, ListeningSession } from '../../utils/voice';
import { openRanahEditorialPrint } from '../../utils/printRanahReport';

type JourneyTab = 'discovery' | 'problem' | 'future' | 'solution';

interface Props {
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onOpenProjects?: () => void;
}

const STARTER_SUGGESTIONS = [
  'Saya ingin menyelesaikan masalah banjir di wilayah saya',
  'Apa itu pertanian regeneratif dan bagaimana manfaatnya untuk lingkungan?',
  'Bagaimana potensi energi surya komunal untuk desa terpencil?',
  'Bantu saya merancang program pengelolaan sampah berbasis komunitas',
];

export function ChatWorkspace({ initialPrompt, onConsumeInitialPrompt, onOpenProjects }: Props) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Journey Stage Tabs (each stage has its own full-width view!)
  const [journeyTab, setJourneyTab] = useState<JourneyTab>('discovery');
  const [stageArtifacts, setStageArtifacts] = useState<{
    problemMap: any | null;
    dataAnalysis: any | null;
    futureScenario: any | null;
    solutionProgram: any | null;
  }>({
    problemMap: null,
    dataAnalysis: null,
    futureScenario: null,
    solutionProgram: null,
  });

  const [listening, setListening] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [editingSolution, setEditingSolution] = useState(false);
  const [autoSpeakReply, setAutoSpeakReply] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const listenRef = useRef<ListeningSession | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const consumedPromptRef = useRef<string | null>(null);

  const extractArtifacts = (msgs: ChatMessage[]) => {
    let problemMap: any = null;
    let dataAnalysis: any = null;
    let futureScenario: any = null;
    let solutionProgram: any = null;
    for (const m of msgs) {
      const vp = m.metadata?.visual_payload;
      if (!vp) continue;
      if (vp.type === 'systems_map') problemMap = vp.data;
      if (vp.type === 'data_analysis') dataAnalysis = vp.data;
      if (vp.type === 'scenario') futureScenario = vp.data;
      if (vp.type === 'program') solutionProgram = vp.data;
    }
    return { problemMap, dataAnalysis, futureScenario, solutionProgram };
  };

  const loadConversations = async () => {
    const list = await api.listConversations();
    setConversations(list);
    if (list.length === 0) {
      const created = await api.createConversation('Percakapan Baru');
      setConversations([created]);
      setActiveConvId(created.id);
      return created.id;
    }
    if (!activeConvId) {
      setActiveConvId(list[0].id);
      return list[0].id;
    }
    return activeConvId;
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    api.getMessages(activeConvId).then((msgs) => {
      setMessages(msgs);
      setStageArtifacts(extractArtifacts(msgs));
      setJourneyTab('discovery');
    });
  }, [activeConvId]);

  useEffect(() => {
    if (initialPrompt && initialPrompt !== consumedPromptRef.current) {
      consumedPromptRef.current = initialPrompt;
      (async () => {
        const created = await api.createConversation(initialPrompt.slice(0, 50));
        setConversations((prev) => [created, ...prev]);
        setActiveConvId(created.id);
        setMessages([]);
        setStageArtifacts({ problemMap: null, dataAnalysis: null, futureScenario: null, solutionProgram: null });
        setJourneyTab('discovery');
        await handleSend(initialPrompt, created.id);
        onConsumeInitialPrompt?.();
      })();
    }
  }, [initialPrompt]);

  useEffect(() => {
    if (journeyTab === 'discovery') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, journeyTab]);

  const handleNewConversation = async () => {
    const created = await api.createConversation('Percakapan Baru');
    setConversations((prev) => [created, ...prev]);
    setActiveConvId(created.id);
    setMessages([]);
    setStageArtifacts({ problemMap: null, dataAnalysis: null, futureScenario: null, solutionProgram: null });
    setJourneyTab('discovery');
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.deleteConversation(id);
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    if (activeConvId === id) {
      if (next.length > 0) {
        setActiveConvId(next[0].id);
      } else {
        setActiveConvId('');
        setMessages([]);
        setStageArtifacts({ problemMap: null, dataAnalysis: null, futureScenario: null, solutionProgram: null });
        setJourneyTab('discovery');
      }
    }
  };

  const handleSaveAsProject = async () => {
    if (!activeConvId || messages.length === 0 || savingProject) return;
    setSavingProject(true);
    try {
      const proj = await api.createProjectFromConversation(activeConvId);
      emitMascotEvent({
        mood: 'proud',
        message: 'Siap! Seluruh tahapan percakapan ini sudah tersimpan di Project Workspace.',
        speak: true,
      });
      pushRanahNotification('Proyek Tersimpan', `"${proj.title}" kini ada di menu Proyek.`);
      onOpenProjects?.();
    } catch (err: any) {
      emitMascotEvent({ mood: 'surprised', message: `Maaf, proyek belum bisa disimpan: ${err.message}`, speak: false });
    } finally {
      setSavingProject(false);
    }
  };

  const handleSpeakMessage = (msg: ChatMessage) => {
    if (speakingMsgId === msg.id) {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    const spoken = stripMarkdownForSpeech(msg.content);
    setSpeakingMsgId(msg.id);
    speakIndonesian(spoken, {
      onStart: () => setSpeakingMsgId(msg.id),
      onEnd: () => setSpeakingMsgId(null),
    });
  };

  const toggleVoiceInput = () => {
    if (listening) {
      listenRef.current?.stop();
      setListening(false);
      return;
    }
    setListening(true);
    emitMascotEvent({ mood: 'curious', message: 'Aku mendengarkan suaramu ya...', speak: false });
    listenRef.current = startIndonesianListening({
      onInterim: (txt) => setInput(txt),
      onFinal: (txt) => {
        setListening(false);
        setInput(txt);
        setAutoSpeakReply(true);
        handleSend(txt);
      },
      onEnd: () => setListening(false),
    });
  };

  const mapVisualToTab = (vp: VisualPayload): { tab: JourneyTab; label: string } => {
    if (vp.type === 'systems_map' || vp.type === 'data_analysis') {
      return { tab: 'problem', label: 'Buka Tab Problem Intelligence →' };
    }
    if (vp.type === 'scenario') {
      return { tab: 'future', label: 'Buka Tab Future Intelligence →' };
    }
    return { tab: 'solution', label: 'Buka Tab Solution Design →' };
  };

  const handleSend = async (textToSend?: string, overrideConvId?: string, autoSwitchToTab?: JourneyTab) => {
    const content = (textToSend ?? input).trim();
    if (!content || loading) return;
    let convId = overrideConvId || activeConvId;
    if (!convId) {
      const created = await api.createConversation(content.slice(0, 50));
      setConversations((prev) => [created, ...prev]);
      convId = created.id;
      setActiveConvId(convId);
    }

    setInput('');
    if (!autoSwitchToTab) setJourneyTab('discovery');

    const tempUser: ChatMessage = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content,
    };
    setMessages((prev) => [...prev, tempUser]);
    setLoading(true);
    emitMascotEvent({
      mood: 'thinking',
      message: 'Hmm, aku bantu cari referensi dan analisisnya ya...',
      speak: false,
    });

    try {
      const reply = await api.sendMessage(convId, content);
      setMessages((prev) => {
        const updated = [...prev, reply];
        setStageArtifacts(extractArtifacts(updated));
        return updated;
      });
      if (reply.metadata?.visual_payload) {
        if (autoSwitchToTab) {
          setJourneyTab(autoSwitchToTab);
        }
        emitMascotEvent({
          mood: 'excited',
          message: 'Hasil tahapan barunya siap! Kamu bisa buka tab tahapannya di atas.',
          speak: false,
        });
        pushRanahNotification('Tahap Analisis Siap', 'Buka tab Problem, Future, atau Solution untuk melihat detailnya.');
      } else {
        emitMascotEvent({
          mood: 'happy',
          message: 'Ini dia hasil analisis yang aku temukan untukmu!',
          speak: false,
        });
      }
      if (autoSpeakReply && reply?.content) {
        const spoken = stripMarkdownForSpeech(reply.content);
        setSpeakingMsgId(reply.id);
        speakIndonesian(spoken, {
          onStart: () => setSpeakingMsgId(reply.id),
          onEnd: () => setSpeakingMsgId(null),
        });
      }
      loadConversations();
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Maaf, terjadi kendala saat memproses permintaan Anda: ${err.message}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const hasDiscovery = messages.some((m) => m.role === 'assistant');
  const latestSufficiency = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.metadata?.context_sufficiency)?.metadata?.context_sufficiency || null;
  const hasProblem = Boolean(stageArtifacts.problemMap || stageArtifacts.dataAnalysis);
  const hasFuture = Boolean(stageArtifacts.futureScenario);
  const hasSolution = Boolean(stageArtifacts.solutionProgram);
  const canOpenProblem = hasProblem || (hasDiscovery && Boolean(latestSufficiency ? latestSufficiency.ready_for_mapping : true));

  const stageTabs: { id: JourneyTab; step: string; label: string; ready: boolean; unlocked: boolean; icon: any }[] = [
    { id: 'discovery', step: '01', label: 'Percakapan & Discovery', ready: canOpenProblem, unlocked: true, icon: MessageSquare },
    { id: 'problem', step: '02', label: 'Problem Intelligence', ready: hasProblem, unlocked: canOpenProblem, icon: GitFork },
    { id: 'future', step: '03', label: 'Future Intelligence', ready: hasFuture, unlocked: canOpenProblem && hasProblem, icon: Compass },
    { id: 'solution', step: '04', label: 'Solution Design', ready: hasSolution, unlocked: canOpenProblem && hasProblem && hasFuture, icon: Lightbulb },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100dvh-146px)] md:h-[calc(100dvh-114px)]">
      {/* Left: Conversation History */}
      <aside className="hidden lg:flex lg:col-span-2 flex-col bg-white border border-[#E9E3D8] rounded-2xl overflow-hidden">
        <div className="p-3.5 border-b border-[#E9E3D8] flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#4E5E53]">Riwayat</span>
          <button
            onClick={handleNewConversation}
            aria-label="Buat percakapan baru"
            className="w-8 h-8 rounded-xl bg-[#E7EDE5] hover:bg-[#354F3D] text-[#354F3D] hover:text-white flex items-center justify-center transition"
            title="Percakapan Baru"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.map((c) => (
            <div
              key={c.id}
              onClick={() => setActiveConvId(c.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setActiveConvId(c.id)}
              className={`group w-full text-left px-3 py-2.5 rounded-xl text-xs transition flex items-center justify-between gap-1.5 cursor-pointer ${
                activeConvId === c.id
                  ? 'bg-[#E7EDE5] text-[#223026] font-semibold'
                  : 'text-[#4E5E53] hover:bg-[#F8F7F2]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-3.5 h-3.5 shrink-0 text-[#79947B]" />
                <span className="truncate">{c.title}</span>
              </div>
              <button
                onClick={(e) => handleDeleteConversation(c.id, e)}
                aria-label="Hapus percakapan"
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#B96D61]/15 text-[#7A877D] hover:text-[#B96D61] transition shrink-0"
                title="Hapus percakapan"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Full-Width Tabbed Journey Workspace */}
      <section className="lg:col-span-10 flex flex-col bg-white border border-[#E9E3D8] rounded-2xl overflow-hidden">
        {/* Top Bar: Identity + Actions */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[#E9E3D8] bg-[#FCFBF8] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <RanahLogo size={26} />
            <div>
              <div className="text-sm font-bold text-[#223026] leading-tight">RANAH AI</div>
              <div className="text-[11px] text-[#4E5E53]">Dari percakapan menuju solusi nyata</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                onClick={handleSaveAsProject}
                disabled={savingProject}
                className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs px-3.5 py-1.5 rounded-full bg-[#354F3D] hover:bg-[#2A4031] disabled:opacity-60 text-white font-semibold transition"
              >
                <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                <span>{savingProject ? 'Menyimpan...' : '05. Simpan ke Project Workspace'}</span>
              </button>
            )}
            <button
              onClick={() => setAutoSpeakReply((v) => !v)}
              title="Otomatis bacakan jawaban RANAH AI"
              className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] px-2.5 py-1.5 rounded-full border font-medium transition ${
                autoSpeakReply
                  ? 'bg-[#354F3D] text-white border-[#354F3D]'
                  : 'bg-[#F8F7F2] text-[#4E5E53] border-[#E9E3D8] hover:bg-[#E7EDE5]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{autoSpeakReply ? 'Suara Auto: ON' : 'Suara Auto'}</span>
            </button>
          </div>
        </div>

        {/* 4-Stage Dedicated Tab Bar (Matching RANAH End-to-End Flow) */}
        <div className="px-3 sm:px-5 py-2 border-b border-[#E9E3D8] bg-[#F8F7F2]/70 flex items-center gap-1.5 overflow-x-auto">
          {stageTabs.map((t) => {
            const Icon = t.icon;
            const active = journeyTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setJourneyTab(t.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
                  active
                    ? 'bg-white text-[#354F3D] border-[#79947B] shadow-sm'
                    : t.unlocked
                      ? 'bg-transparent text-[#4E5E53] border-transparent hover:bg-white/70'
                      : 'bg-transparent text-[#8A968D] border-transparent opacity-70 hover:bg-white/40'
                }`}
              >
                <span className="text-[10px] font-bold opacity-60">{t.step}</span>
                {!t.unlocked ? (
                  <Lock className="w-3 h-3 shrink-0 text-[#9A6F2E]" />
                ) : (
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{t.label}</span>
                {t.id !== 'discovery' && t.ready && (
                  <span className="w-2 h-2 rounded-full bg-[#5D8A66]" title="Hasil tersedia" />
                )}
              </button>
            );
          })}
        </div>

        {/* ==================== TAB 01: PERCAKAPAN & AI DISCOVERY ==================== */}
        {journeyTab === 'discovery' && (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
              <div className="max-w-3xl mx-auto space-y-6">
                {messages.length === 0 && (
                  <div className="py-8 text-center space-y-5">
                    <div className="flex justify-center">
                      <RanahLogo size={48} />
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="font-heading text-xl font-bold text-[#223026]">
                        Mari memahami persoalan bersama
                      </h2>
                      <p className="text-sm text-[#4E5E53] max-w-md mx-auto leading-relaxed">
                        Ceritakan kondisi wilayah, tanyakan isu lingkungan, atau sekadar ngobrol santai. Setelah konteks cukup, kita bisa lanjut ke <b>Problem</b>, <b>Future</b>, dan <b>Solution Design</b>.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto pt-2">
                      {STARTER_SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          onClick={() => handleSend(s)}
                          className="text-left px-4 py-3 rounded-2xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-xs sm:text-sm text-[#223026] transition leading-snug"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) => {
                  const vpTarget = m.metadata?.visual_payload ? mapVisualToTab(m.metadata.visual_payload) : null;
                  return (
                    <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                      {m.role === 'assistant' && (
                        <div className="flex items-center gap-2 mb-1.5 text-xs font-semibold text-[#354F3D]">
                          <RanahLogo size={18} />
                          <span>RANAH Assistant</span>
                        </div>
                      )}

                      <div
                        className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3.5 ${
                          m.role === 'user'
                            ? 'bg-[#E7EDE5] text-[#223026] rounded-br-sm text-sm sm:text-[15px] leading-relaxed'
                            : 'bg-[#FCFBF8] border border-[#E9E3D8] text-[#223026] rounded-bl-sm'
                        }`}
                      >
                        {m.role === 'user' ? (
                          <div>{m.content}</div>
                        ) : (
                          <div className="markdown-body">
                            <ReactMarkdown>{m.content}</ReactMarkdown>
                          </div>
                        )}
                      </div>

                      {m.role === 'assistant' && m.metadata && (
                        <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] space-y-2">
                          <div className="flex flex-wrap gap-2 items-center">
                            <button
                              onClick={() => handleSpeakMessage(m)}
                              className={`inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-xl border font-medium transition ${
                                speakingMsgId === m.id
                                  ? 'bg-[#B96D61] text-white border-[#B96D61]'
                                  : 'bg-[#F8F7F2] hover:bg-[#E7EDE5] text-[#354F3D] border-[#E9E3D8]'
                              }`}
                            >
                              {speakingMsgId === m.id ? (
                                <>
                                  <Square className="w-3 h-3 fill-current" /> Berhenti
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" /> Bacakan
                                </>
                              )}
                            </button>
                            {vpTarget && (
                              <button
                                onClick={() => setJourneyTab(vpTarget.tab)}
                                className="text-xs px-3.5 py-1.5 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white font-semibold transition"
                              >
                                {vpTarget.label}
                              </button>
                            )}
                          </div>

                          {m.metadata.context_sufficiency && (
                            <div
                              className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
                                m.metadata.context_sufficiency.ready_for_mapping
                                  ? 'bg-[#E7EDE5]/70 border-[#79947B]/40 text-[#223026]'
                                  : 'bg-[#FFF8EB] border-[#D8B98A]/60 text-[#6B4E23]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold">
                                  {m.metadata.context_sufficiency.ready_for_mapping
                                    ? `✓ Konteks cukup (${m.metadata.context_sufficiency.location || 'Wilayah teridentifikasi'}) — Siap ke 02 Problem Intelligence`
                                    : `Konteks belum lengkap (${m.metadata.context_sufficiency.score}%) — Jawab pertanyaan di atas dulu`}
                                </span>
                                {m.metadata.context_sufficiency.ready_for_mapping && !hasProblem && (
                                  <button
                                    onClick={() => setJourneyTab('problem')}
                                    className="px-3 py-1 rounded-full bg-[#354F3D] hover:bg-[#2A4031] text-white text-[11px] font-semibold transition"
                                  >
                                    Buka 02 Problem Intelligence →
                                  </button>
                                )}
                              </div>
                              {!m.metadata.context_sufficiency.ready_for_mapping &&
                                m.metadata.context_sufficiency.missing.length > 0 && (
                                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                                    {m.metadata.context_sufficiency.missing.map((miss, idx) => (
                                      <li key={idx}>Masih perlu: {miss}</li>
                                    ))}
                                  </ul>
                                )}
                            </div>
                          )}

                          {m.metadata.user_steps && m.metadata.user_steps.length > 0 && (
                            <details className="text-xs bg-white border border-[#E9E3D8] rounded-xl px-3 py-2">
                              <summary className="cursor-pointer font-medium text-[#4E5E53] flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#79947B]" />
                                Bagaimana RANAH menyusun jawaban ini ({m.metadata.user_steps.length} langkah)
                              </summary>
                              <ul className="mt-2 space-y-1 pl-5 list-disc text-xs text-[#4E5E53]">
                                {m.metadata.user_steps.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ul>
                            </details>
                          )}

                          {m.metadata.citations && m.metadata.citations.length > 0 && (
                            <details className="text-xs bg-white border border-[#E9E3D8] rounded-xl px-3 py-2">
                              <summary className="cursor-pointer font-medium text-[#4E5E53] flex items-center gap-1.5">
                                <BookOpen className="w-3.5 h-3.5 text-[#71899B]" />
                                Bukti & Sumber Referensi ({m.metadata.citations.length} dokumen)
                              </summary>
                              <div className="mt-2 space-y-2">
                                {m.metadata.citations.map((c, idx) => (
                                  <div key={idx} className="text-xs bg-[#F8F7F2] p-2.5 rounded-lg border border-[#E9E3D8]">
                                    <div className="font-semibold text-[#354F3D]">
                                      {c.filename} · {c.section}
                                    </div>
                                    <div className="text-[#4E5E53] mt-0.5 leading-relaxed">{c.excerpt}</div>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}

                          {m.metadata.suggested_followups && m.metadata.suggested_followups.length > 0 && (
                            <div className="pt-1 space-y-1.5">
                              <div className="text-[11px] font-semibold text-[#4E5E53]">Langkah berikutnya</div>
                              <div className="flex flex-wrap gap-1.5">
                                {m.metadata.suggested_followups.map((sf, idx) => (
                                  <button
                                    key={idx}
                                    onClick={() => handleSend(sf)}
                                    className="text-xs px-3 py-1.5 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-[#223026] transition"
                                  >
                                    {sf}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {loading && (
                  <div className="flex items-center gap-2.5 text-sm text-[#354F3D] bg-[#E7EDE5]/70 px-4 py-3 rounded-2xl w-fit">
                    <RanahLogo size={18} />
                    <span>Sedang mencari referensi yang relevan dan menganalisis informasi...</span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* Calm Input Bar */}
            <div className="p-3.5 border-t border-[#E9E3D8] bg-[#FCFBF8]">
              <div className="max-w-3xl mx-auto flex items-center gap-2.5">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  aria-label="Tulis pertanyaan untuk RANAH AI"
                  placeholder={listening ? 'Sedang mendengarkan suaramu...' : 'Tulis atau tekan mikrofon untuk bertanya...'}
                  className="flex-1 text-sm sm:text-[15px] px-4 py-2.5 rounded-2xl border border-[#E9E3D8] focus:border-[#354F3D] focus:outline-none bg-white text-[#223026] placeholder:text-[#7A877D]"
                />
                <button
                  onClick={toggleVoiceInput}
                  aria-label={listening ? 'Hentikan mikrofon' : 'Tanya lewat suara'}
                  className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center transition ${
                    listening
                      ? 'bg-[#B96D61] text-white animate-pulse'
                      : 'bg-[#F8F7F2] hover:bg-[#E7EDE5] text-[#354F3D] border border-[#E9E3D8]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => handleSend()}
                  disabled={loading || !input.trim()}
                  aria-label="Kirim pesan"
                  className="min-w-[44px] min-h-[44px] px-4 rounded-2xl bg-[#354F3D] hover:bg-[#2A4031] disabled:opacity-40 text-white text-sm font-medium flex items-center justify-center gap-1.5 transition"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Kirim</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* ==================== TAB 02: PROBLEM INTELLIGENCE ==================== */}
        {journeyTab === 'problem' && (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="max-w-5xl mx-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#79947B]">Tahap 02 · Problem Intelligence</div>
                  <h2 className="font-heading text-lg font-bold text-[#223026]">
                    Pemetaan Masalah, Root Cause & Analisis Data Wilayah
                  </h2>
                </div>
                {canOpenProblem && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        handleSend('Buatkan peta akar masalah (Problem Tree / DPSIR) dari diskusi kita', undefined, 'problem')
                      }
                      disabled={loading}
                      className="px-3.5 py-2 rounded-xl bg-[#E7EDE5] hover:bg-[#354F3D] text-[#354F3D] hover:text-white text-xs font-semibold transition"
                    >
                      {loading ? 'Menyusun...' : 'Buat / Perbarui Peta Masalah'}
                    </button>
                    <button
                      onClick={() =>
                        handleSend('Analisis data wilayah, tampilkan korelasi, klastering K-Means, dan deteksi anomali', undefined, 'problem')
                      }
                      disabled={loading}
                      className="px-3.5 py-2 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-[#223026] text-xs font-semibold transition"
                    >
                      Analisis Data Wilayah
                    </button>
                  </div>
                )}
              </div>

              {!canOpenProblem ? (
                <div className="bg-[#F8F7F2] border border-dashed border-[#D8D3C8] rounded-3xl p-10 text-center space-y-3">
                  <Lock className="w-8 h-8 text-[#9A6F2E] mx-auto" />
                  <div className="font-heading font-bold text-base text-[#223026]">
                    {!hasDiscovery
                      ? 'Tahap 02 masih kosong — mulai ngobrol dulu di Tahap 01'
                      : 'Konteks masih umum — lengkapi dulu lewat tanya-jawab di Tahap 01'}
                  </div>
                  <p className="text-xs sm:text-sm text-[#4E5E53] max-w-md mx-auto leading-relaxed">
                    {!hasDiscovery
                      ? 'Ceritakan isu atau topik lingkungan di 01 Percakapan & Discovery terlebih dahulu agar RANAH punya konteks nyata untuk memetakan akar masalah di sini.'
                      : 'Pendekatan tiap wilayah berbeda (misalnya pedesaan Kalimantan, Jawa, karst, atau pesisir). Jawab pertanyaan klarifikasi RANAH di Tahap 01 agar peta akar masalah benar-benar mengerucut dan akurat.'}
                  </p>
                  {latestSufficiency && latestSufficiency.missing.length > 0 && (
                    <div className="max-w-md mx-auto text-left bg-white border border-[#E9E3D8] rounded-2xl p-3 text-xs text-[#6B4E23] space-y-1">
                      <div className="font-bold">Informasi yang masih dibutuhkan:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {latestSufficiency.missing.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <button
                    onClick={() => setJourneyTab('discovery')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold transition"
                  >
                    Kembali ke 01 Percakapan &amp; Discovery <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : !hasProblem ? (
                <div className="bg-[#F8F7F2] border border-[#E9E3D8] rounded-3xl p-8 text-center space-y-3">
                  <GitFork className="w-8 h-8 text-[#79947B] mx-auto" />
                  <div className="font-heading font-bold text-base text-[#223026]">
                    Belum ada peta masalah atau analisis data pada sesi ini
                  </div>
                  <p className="text-xs sm:text-sm text-[#4E5E53] max-w-md mx-auto">
                    Setelah Anda bercerita di tab <b>Percakapan & Discovery</b>, klik tombol di atas untuk menyusun peta DPSIR / Problem Tree atau menganalisis data wilayah.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {stageArtifacts.problemMap && (
                    <div className="space-y-3">
                      <SystemsMapCanvas
                        graph={stageArtifacts.problemMap}
                        height={420}
                        onNodeAsk={(label, cat) =>
                          handleSend(`Jelaskan lebih dalam faktor ${cat} "${label}" beserta penyebab, dampak, dan cara mengatasinya`)
                        }
                      />
                      {stageArtifacts.problemMap.graph_metrics?.top_leverage_points && (
                        <div className="p-4 rounded-2xl bg-[#E7EDE5]/70 border border-[#E9E3D8] text-xs space-y-1.5">
                          <div className="font-bold text-[#354F3D]">Faktor Prioritas (Titik Ungkit Utama)</div>
                          {stageArtifacts.problemMap.graph_metrics.top_leverage_points.map((lp: any) => (
                            <div key={lp.id} className="flex justify-between text-[#223026]">
                              <span>{lp.label} ({lp.category})</span>
                              <span className="font-semibold text-[#354F3D]">skor {lp.degree_centrality}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {stageArtifacts.dataAnalysis && (
                    <div className="bg-[#FCFBF8] border border-[#E9E3D8] rounded-2xl p-4 space-y-4">
                      {stageArtifacts.dataAnalysis.chart && <EChartBox chart={stageArtifacts.dataAnalysis.chart} height={290} />}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-white border border-[#E9E3D8]">
                          <div className="text-[#4E5E53]">Total Observasi</div>
                          <div className="text-xl font-bold text-[#223026]">{stageArtifacts.dataAnalysis.profile?.rows}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#D8B98A]/20 border border-[#D8B98A]/50">
                          <div className="text-[#6B4E23]">Anomali Terdeteksi</div>
                          <div className="text-xl font-bold text-[#6B4E23]">{stageArtifacts.dataAnalysis.anomalies?.anomalies_detected}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      onClick={() =>
                        handleSend('Simulasikan skenario masa depan 5 tahun dan tampilkan Emerging Issue Radar dari masalah ini', undefined, 'future')
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold"
                    >
                      Lanjut ke Tahap 03: Future Intelligence <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 03: FUTURE INTELLIGENCE ==================== */}
        {journeyTab === 'future' && (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="max-w-5xl mx-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#79947B]">Tahap 03 · Future Intelligence</div>
                  <h2 className="font-heading text-lg font-bold text-[#223026]">
                    Simulasi Skenario, Proyeksi Risiko & Emerging Issue Radar
                  </h2>
                </div>
                {hasDiscovery && hasProblem && (
                  <button
                    onClick={() =>
                      handleSend('Simulasikan skenario intervensi 5 tahun dan tampilkan Emerging Issue Radar dari diskusi ini', undefined, 'future')
                    }
                    disabled={loading}
                    className="px-4 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {loading ? 'Mensimulasikan...' : 'Jalankan Simulasi & Radar'}
                  </button>
                )}
              </div>

              {!hasDiscovery || !hasProblem ? (
                <div className="bg-[#F8F7F2] border border-dashed border-[#D8D3C8] rounded-3xl p-10 text-center space-y-3">
                  <Lock className="w-8 h-8 text-[#9A6F2E] mx-auto" />
                  <div className="font-heading font-bold text-base text-[#223026]">
                    Tahap 03 masih kosong — selesaikan Tahap {!hasDiscovery ? '01' : '02'} dulu
                  </div>
                  <p className="text-xs sm:text-sm text-[#4E5E53] max-w-md mx-auto leading-relaxed">
                    {!hasDiscovery
                      ? 'Belum ada topik yang dibahas. Mulai percakapan di Tahap 01 lalu petakan masalah di Tahap 02 sebelum menjalankan simulasi masa depan.'
                      : 'Selesaikan pemetaan masalah di 02 Problem Intelligence terlebih dahulu agar simulasi skenario 5 tahun & Emerging Issue Radar tersusun sesuai akar masalah yang Anda bahas.'}
                  </p>
                  <button
                    onClick={() => setJourneyTab(!hasDiscovery ? 'discovery' : 'problem')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold transition"
                  >
                    {!hasDiscovery ? 'Buka 01 Percakapan & Discovery' : 'Buka 02 Problem Intelligence'}{' '}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : !hasFuture ? (
                <div className="bg-[#F8F7F2] border border-[#E9E3D8] rounded-3xl p-8 text-center space-y-3">
                  <Compass className="w-8 h-8 text-[#79947B] mx-auto" />
                  <div className="font-heading font-bold text-base text-[#223026]">
                    Belum ada simulasi skenario pada sesi ini
                  </div>
                  <p className="text-xs sm:text-sm text-[#4E5E53] max-w-md mx-auto">
                    Klik <b>Jalankan Simulasi & Radar</b> untuk memproyeksikan dampak 5 tahun (BAU vs Intervensi vs Iklim Ekstrem) beserta potensi risiko turunannya.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {stageArtifacts.futureScenario.dl_prediction && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-4 rounded-2xl bg-[#B96D61]/12 border border-[#B96D61]/30">
                        <div className="text-xs font-semibold text-[#7E3E34]">Estimasi Risiko Baseline</div>
                        <div className="text-3xl font-bold text-[#7E3E34] mt-1">
                          {stageArtifacts.futureScenario.dl_prediction.baseline.environmental_risk_score}
                        </div>
                        <div className="text-xs text-[#7E3E34]">
                          Kategori: {stageArtifacts.futureScenario.dl_prediction.baseline.risk_level}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-[#E7EDE5] border border-[#79947B]/40">
                        <div className="text-xs font-semibold text-[#354F3D]">Estimasi Pasca Intervensi</div>
                        <div className="text-3xl font-bold text-[#354F3D] mt-1">
                          {stageArtifacts.futureScenario.dl_prediction.after_intervention.environmental_risk_score}
                        </div>
                        <div className="text-xs text-[#354F3D]">
                          Turun -{stageArtifacts.futureScenario.dl_prediction.risk_reduction} poin risiko
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-[#71899B]/15 border border-[#71899B]/35">
                        <div className="text-xs font-semibold text-[#2E4A5E]">Peningkatan Keberlanjutan</div>
                        <div className="text-3xl font-bold text-[#2E4A5E] mt-1">
                          +{stageArtifacts.futureScenario.dl_prediction.sustainability_gain}
                        </div>
                        <div className="text-xs text-[#2E4A5E]">Indeks Keberlanjutan (simulasi)</div>
                      </div>
                    </div>
                  )}

                  {(stageArtifacts.futureScenario.fcm?.executive_summary ||
                    (stageArtifacts.futureScenario.fcm?.action_guidance &&
                      stageArtifacts.futureScenario.fcm.action_guidance.length > 0)) && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#E7EDE5]/55 border border-[#79947B]/40 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#354F3D]">
                        Makna Simulasi &amp; Panduan Pengambilan Tindakan Berbasis Data
                      </div>
                      {stageArtifacts.futureScenario.fcm?.executive_summary && (
                        <p className="text-sm text-[#223026] leading-relaxed">
                          {stageArtifacts.futureScenario.fcm.executive_summary}
                        </p>
                      )}
                      {stageArtifacts.futureScenario.fcm?.action_guidance &&
                        stageArtifacts.futureScenario.fcm.action_guidance.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="text-xs font-semibold text-[#354F3D]">Rekomendasi Tindakan Prioritas:</div>
                            <ul className="space-y-1 text-xs text-[#223026] list-disc pl-5">
                              {stageArtifacts.futureScenario.fcm.action_guidance.map((step: string, i: number) => (
                                <li key={i} className="leading-relaxed">{step}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                    </div>
                  )}

                  {stageArtifacts.futureScenario.fcm?.chart && (
                    <div className="bg-white border border-[#E9E3D8] rounded-2xl p-4">
                      <EChartBox chart={stageArtifacts.futureScenario.fcm.chart} height={290} />
                      <div className="mt-2 text-xs text-[#4E5E53] bg-[#F8F7F2] p-2.5 rounded-xl">
                        {stageArtifacts.futureScenario.fcm.uncertainty_note}
                      </div>
                    </div>
                  )}

                  {stageArtifacts.futureScenario.fcm?.emerging_issue_radar && (
                    <div className="space-y-2.5">
                      <div className="text-sm font-bold text-[#6B4E23] flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-[#B96D61]" />
                        Emerging Issue Radar (Potensi Risiko Turunan)
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {stageArtifacts.futureScenario.fcm.emerging_issue_radar.map((ei: any, idx: number) => (
                          <div key={idx} className="p-3.5 rounded-2xl bg-[#D8B98A]/18 border border-[#D8B98A]/50 text-xs space-y-1.5">
                            <div className="font-bold text-[#223026]">{ei.emerging_issue}</div>
                            <div className="text-[#4E5E53]"><b>Jalur Dampak:</b> {ei.causal_pathway}</div>
                            <div className="text-[#4E5E53]"><b>Horizon:</b> {ei.time_horizon} · <b>Keyakinan:</b> {Math.round(ei.confidence * 100)}%</div>
                            <div className="text-[#354F3D]"><b>Indikator Pantau:</b> {ei.suggested_monitoring_indicator}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      onClick={() =>
                        handleSend('Rancang program, Theory of Change, dan KPI monitoring berdasarkan analisis dan skenario ini', undefined, 'solution')
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold"
                    >
                      Lanjut ke Tahap 04: Solution Design <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 04: SOLUTION DESIGN ==================== */}
        {journeyTab === 'solution' && (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="max-w-5xl mx-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#79947B]">Tahap 04 · Solution Design</div>
                  <h2 className="font-heading text-lg font-bold text-[#223026]">
                    Theory of Change, Rancangan Program & Indikator KPI
                  </h2>
                </div>
                {hasDiscovery && hasProblem && hasFuture && (
                  <div className="flex flex-wrap items-center gap-2">
                    {hasSolution && (
                      <button
                        onClick={() => setEditingSolution((e) => !e)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
                          editingSolution
                            ? 'bg-[#354F3D] text-white border-[#354F3D]'
                            : 'bg-white hover:bg-[#F8F7F2] text-[#223026] border-[#E9E3D8]'
                        }`}
                      >
                        {editingSolution ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                        {editingSolution ? 'Selesai Edit' : 'Edit Rancangan'}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setEditingSolution(false);
                        handleSend('Rancang Theory of Change, KPI monitoring, dan strategi keberlanjutan secara rinci sesuai topik diskusi kita', undefined, 'solution');
                      }}
                      disabled={loading}
                      className="px-4 py-2 rounded-xl bg-[#E7EDE5] hover:bg-[#354F3D] text-[#354F3D] hover:text-white text-xs font-semibold transition"
                    >
                      {loading ? 'Menyusun...' : 'Buat / Perbarui Rancangan'}
                    </button>
                  </div>
                )}
              </div>

              {!hasDiscovery || !hasProblem || !hasFuture ? (
                <div className="bg-[#F8F7F2] border border-dashed border-[#D8D3C8] rounded-3xl p-10 text-center space-y-3">
                  <Lock className="w-8 h-8 text-[#9A6F2E] mx-auto" />
                  <div className="font-heading font-bold text-base text-[#223026]">
                    Tahap 04 masih kosong — selesaikan Tahap {!hasDiscovery ? '01' : !hasProblem ? '02' : '03'} dulu
                  </div>
                  <p className="text-xs sm:text-sm text-[#4E5E53] max-w-md mx-auto leading-relaxed">
                    {!hasDiscovery
                      ? 'Belum ada topik percakapan. Mulai dari 01 Percakapan → 02 Problem Intelligence → 03 Future Intelligence terlebih dahulu.'
                      : !hasProblem
                        ? 'Petakan akar masalah di 02 Problem Intelligence terlebih dahulu sebelum merancang solusi.'
                        : 'Jalankan simulasi risiko di 03 Future Intelligence terlebih dahulu agar Theory of Change dan KPI program menjawab risiko jangka panjangnya.'}
                  </p>
                  <button
                    onClick={() => setJourneyTab(!hasDiscovery ? 'discovery' : !hasProblem ? 'problem' : 'future')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold transition"
                  >
                    {!hasDiscovery
                      ? 'Buka 01 Percakapan & Discovery'
                      : !hasProblem
                        ? 'Buka 02 Problem Intelligence'
                        : 'Buka 03 Future Intelligence'}{' '}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : !hasSolution ? (
                <div className="bg-[#F8F7F2] border border-[#E9E3D8] rounded-3xl p-8 text-center space-y-3">
                  <Lightbulb className="w-8 h-8 text-[#79947B] mx-auto" />
                  <div className="font-heading font-bold text-base text-[#223026]">
                    Belum ada rancangan program pada sesi ini
                  </div>
                  <p className="text-xs sm:text-sm text-[#4E5E53] max-w-md mx-auto">
                    Klik <b>Buat / Perbarui Rancangan Program</b> untuk menyusun *Theory of Change*, *KPI Monitoring*, dan *Exit Strategy* berdasarkan konteks diskusi Anda.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#E7EDE5] border border-[#79947B]/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/80 text-[#354F3D]">
                        Rekomendasi Dinamis RANAH · Dapat Diedit
                      </span>
                      {editingSolution && (
                        <span className="text-[11px] font-semibold text-[#354F3D]">Mode Edit Aktif</span>
                      )}
                    </div>
                    {editingSolution ? (
                      <div className="space-y-2">
                        <input
                          value={stageArtifacts.solutionProgram.title || ''}
                          onChange={(e) =>
                            setStageArtifacts((prev) => ({
                              ...prev,
                              solutionProgram: { ...prev.solutionProgram, title: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#79947B]/50 font-heading font-bold text-sm text-[#354F3D]"
                          placeholder="Judul program..."
                        />
                        <textarea
                          rows={2}
                          value={stageArtifacts.solutionProgram.goal || ''}
                          onChange={(e) =>
                            setStageArtifacts((prev) => ({
                              ...prev,
                              solutionProgram: { ...prev.solutionProgram, goal: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#79947B]/50 text-xs sm:text-sm text-[#223026]"
                          placeholder="Tujuan utama program..."
                        />
                      </div>
                    ) : (
                      <>
                        <div className="font-heading font-bold text-base text-[#354F3D]">
                          {stageArtifacts.solutionProgram.title}
                        </div>
                        <div className="text-xs sm:text-sm text-[#223026] leading-relaxed">
                          {stageArtifacts.solutionProgram.goal}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 text-xs">
                    {(['inputs', 'activities', 'outputs', 'outcomes', 'impact'] as const).map((st) => {
                      const items: string[] = stageArtifacts.solutionProgram.theory_of_change?.[st] || [];
                      const updateStageItems = (nextItems: string[]) =>
                        setStageArtifacts((prev) => ({
                          ...prev,
                          solutionProgram: {
                            ...prev.solutionProgram,
                            theory_of_change: {
                              ...(prev.solutionProgram?.theory_of_change || {}),
                              [st]: nextItems,
                            },
                          },
                        }));
                      return (
                        <div key={st} className="p-3.5 rounded-2xl bg-[#F8F7F2] border border-[#E9E3D8] space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="text-[11px] font-bold uppercase text-[#354F3D]">{st}</div>
                            {editingSolution && (
                              <button
                                onClick={() => updateStageItems([...items, 'Poin baru...'])}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-[#E7EDE5] text-[#354F3D] font-semibold"
                              >
                                + Tambah
                              </button>
                            )}
                          </div>
                          {editingSolution ? (
                            <div className="space-y-1.5">
                              {items.map((it: string, i: number) => (
                                <div key={i} className="flex items-start gap-1">
                                  <textarea
                                    rows={2}
                                    value={it}
                                    onChange={(e) => {
                                      const copy = [...items];
                                      copy[i] = e.target.value;
                                      updateStageItems(copy);
                                    }}
                                    className="flex-1 px-2 py-1 rounded-lg bg-white border border-[#DDD7CB] text-[11px] text-[#223026]"
                                  />
                                  <button
                                    onClick={() => updateStageItems(items.filter((_, idx) => idx !== i))}
                                    className="p-1 text-[#B96D61] hover:bg-[#B96D61]/10 rounded"
                                    title="Hapus poin"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <ul className="list-disc pl-4 space-y-1 text-[#223026]">
                              {items.map((it: string, i: number) => (
                                <li key={i}>{it}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {stageArtifacts.solutionProgram.exit_strategy && (
                    <div className="p-3.5 rounded-2xl bg-[#FCFBF8] border border-[#E9E3D8] text-xs space-y-1">
                      <div className="font-bold text-[#354F3D]">Strategi Keberlanjutan (Exit Strategy)</div>
                      {editingSolution ? (
                        <textarea
                          rows={2}
                          value={stageArtifacts.solutionProgram.exit_strategy}
                          onChange={(e) =>
                            setStageArtifacts((prev) => ({
                              ...prev,
                              solutionProgram: { ...prev.solutionProgram, exit_strategy: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#DDD7CB] text-xs text-[#223026]"
                        />
                      ) : (
                        <p className="text-[#4E5E53] leading-relaxed">{stageArtifacts.solutionProgram.exit_strategy}</p>
                      )}
                    </div>
                  )}

                  <div className="border border-[#E9E3D8] rounded-2xl p-4 space-y-2 text-xs overflow-x-auto">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-[#223026]">KPI Monitoring (Output → Outcome → Impact)</div>
                      {editingSolution && (
                        <button
                          onClick={() =>
                            setStageArtifacts((prev) => ({
                              ...prev,
                              solutionProgram: {
                                ...prev.solutionProgram,
                                kpis: [
                                  ...(prev.solutionProgram?.kpis || []),
                                  { level: 'Output', indicator: 'Indikator baru', baseline: '0', target: '100%' },
                                ],
                              },
                            }))
                          }
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-[#E7EDE5] text-[#354F3D] font-semibold"
                        >
                          + Tambah KPI
                        </button>
                      )}
                    </div>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E9E3D8] text-[#4E5E53]">
                          <th className="py-1.5 pr-2">Level</th>
                          <th className="py-1.5 pr-2">Indikator</th>
                          <th className="py-1.5 pr-2">Baseline</th>
                          <th className="py-1.5">Target</th>
                          {editingSolution && <th className="py-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody>
                        {(stageArtifacts.solutionProgram.kpis || []).map((k: any, i: number) => {
                          const updateKpi = (field: string, val: string) =>
                            setStageArtifacts((prev) => {
                              const nextKpis = [...(prev.solutionProgram?.kpis || [])];
                              nextKpis[i] = { ...nextKpis[i], [field]: val };
                              return { ...prev, solutionProgram: { ...prev.solutionProgram, kpis: nextKpis } };
                            });
                          return (
                            <tr key={i} className="border-b border-[#F1ECE2]">
                              <td className="py-2 pr-2 font-semibold text-[#354F3D]">
                                {editingSolution ? (
                                  <input
                                    value={k.level || ''}
                                    onChange={(e) => updateKpi('level', e.target.value)}
                                    className="w-20 px-1.5 py-1 rounded bg-[#F8F7F2] border border-[#DDD7CB] text-xs"
                                  />
                                ) : (
                                  k.level
                                )}
                              </td>
                              <td className="py-2 pr-2">
                                {editingSolution ? (
                                  <input
                                    value={k.indicator || ''}
                                    onChange={(e) => updateKpi('indicator', e.target.value)}
                                    className="w-full px-1.5 py-1 rounded bg-[#F8F7F2] border border-[#DDD7CB] text-xs"
                                  />
                                ) : (
                                  k.indicator
                                )}
                              </td>
                              <td className="py-2 pr-2 text-[#4E5E53]">
                                {editingSolution ? (
                                  <input
                                    value={k.baseline || ''}
                                    onChange={(e) => updateKpi('baseline', e.target.value)}
                                    className="w-24 px-1.5 py-1 rounded bg-[#F8F7F2] border border-[#DDD7CB] text-xs"
                                  />
                                ) : (
                                  k.baseline
                                )}
                              </td>
                              <td className="py-2 font-medium">
                                {editingSolution ? (
                                  <input
                                    value={k.target || ''}
                                    onChange={(e) => updateKpi('target', e.target.value)}
                                    className="w-24 px-1.5 py-1 rounded bg-[#F8F7F2] border border-[#DDD7CB] text-xs"
                                  />
                                ) : (
                                  k.target
                                )}
                              </td>
                              {editingSolution && (
                                <td className="py-2 text-right">
                                  <button
                                    onClick={() =>
                                      setStageArtifacts((prev) => ({
                                        ...prev,
                                        solutionProgram: {
                                          ...prev.solutionProgram,
                                          kpis: (prev.solutionProgram?.kpis || []).filter((_: any, idx: number) => idx !== i),
                                        },
                                      }))
                                    }
                                    className="p-1 text-[#B96D61] hover:bg-[#B96D61]/10 rounded"
                                    title="Hapus KPI"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      onClick={() =>
                        openRanahEditorialPrint({
                          docType: 'proposal',
                          title: stageArtifacts.solutionProgram?.title || 'Rancangan Program RANAH',
                          location: latestSufficiency?.location || 'Wilayah Sasaran',
                          goal: stageArtifacts.solutionProgram?.goal || messages.find((m) => m.role === 'user')?.content,
                          known: latestSufficiency?.known || [],
                          systemsMap: stageArtifacts.problemMap,
                          scenario: stageArtifacts.futureScenario,
                          program: stageArtifacts.solutionProgram,
                        })
                      }
                      className="px-4 py-2.5 rounded-xl bg-[#F8F7F2] hover:bg-[#E7EDE5] border border-[#E9E3D8] text-[#223026] text-xs font-semibold"
                    >
                      Cetak / Simpan PDF Editorial
                    </button>
                    <button
                      onClick={handleSaveAsProject}
                      disabled={savingProject}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#354F3D] hover:bg-[#2A4031] text-white text-xs font-semibold"
                    >
                      <FolderKanban className="w-4 h-4" />
                      {savingProject ? 'Menyimpan...' : 'Lanjut ke Tahap 05: Simpan ke Project Workspace →'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
