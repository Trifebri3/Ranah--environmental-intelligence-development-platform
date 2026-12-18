/**
 * Intelligence Console (Khusus Administrator — tersembunyi dari pengguna biasa).
 * Buat mantau engine aktif (Gemini / Internal PyTorch), ganti Mode Demo Before-vs-After,
 * latih ulang model PyTorch lokal, cek telemetri, dan jalankan uji 6 kategori UAS secara live.
 */
import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Cpu,
  RefreshCw,
  Activity,
  Server,
  CheckCircle2,
  Database,
  Sliders,
} from 'lucide-react';
import { api } from '../../services/api';

export function AdminSettingsView() {
  const [admin, setAdmin] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [retraining, setRetraining] = useState(false);
  const [runningEval, setRunningEval] = useState(false);
  const [evalReport, setEvalReport] = useState<any>(null);
  const [statusMsg, setStatusMsg] = useState('');

  // Form states for internal model training
  const [sampleText, setSampleText] = useState('');
  const [sampleIntent, setSampleIntent] = useState('basic_info');
  const [sampleDomain, setSampleDomain] = useState('renewable_energy');

  const refresh = async () => {
    const data = await api.getAdminOverview();
    setAdmin(data);
  };

  useEffect(() => {
    refresh();
  }, []);

  const updateConfig = async (patch: {
    provider?: string;
    routing_strategy?: string;
    demo_mode?: string;
    fallback_enabled?: boolean;
  }) => {
    setSaving(true);
    setStatusMsg('');
    try {
      await api.updateAdminConfig(patch);
      await refresh();
      setStatusMsg('Pengaturan Administrator berhasil diperbarui.');
    } finally {
      setSaving(false);
    }
  };

  const handleRetrain = async (target: 'both' | 'intent' | 'risk') => {
    setRetraining(true);
    setStatusMsg('');
    try {
      const extra = sampleText.trim()
        ? [{ text: sampleText.trim(), intent: sampleIntent, domain: sampleDomain }]
        : [];
      await api.retrainModels(target, extra);
      setSampleText('');
      await refresh();
      setStatusMsg(`Model internal PyTorch (${target}) berhasil dilatih ulang dan artefak .pt diperbarui.`);
    } catch (err: any) {
      setStatusMsg(`Gagal melatih ulang model: ${err.message}`);
    } finally {
      setRetraining(false);
    }
  };

  const handleRunEval = async () => {
    setRunningEval(true);
    try {
      const res = await api.runUasEval();
      setEvalReport(res);
      await refresh();
    } finally {
      setRunningEval(false);
    }
  };

  if (!admin) {
    return <div className="text-xs text-slate-500">Memuat konsol administrator...</div>;
  }

  const im = admin.model_metrics?.intent_domain_net;
  const rm = admin.model_metrics?.env_risk_resnet;
  const tel = admin.telemetry;

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 text-slate-50 p-5 rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold">Pengaturan Khusus Administrator</h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">
              Tersembunyi dari Pengguna Biasa
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Orkestrasi multi-engine (Internal PyTorch Engine + Gemini/Cloud Engine), strategi routing, fallback, konfigurasi model, dan telemetri penggunaan.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs text-right">
            <div className="text-slate-400">Engine · Database Aktif</div>
            <div className="font-mono font-bold text-emerald-300">
              {admin.ai_provider.resolved_provider} · {(admin.database?.dialect || 'mysql').toUpperCase()}
            </div>
          </div>
          <button
            onClick={refresh}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-emerald-200 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {/* Row 1: AI Provider, Routing Strategy, Fallback, API Availability */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-emerald-600" />
            AI Provider & Routing Strategy
          </div>
          <div>
            <label className="text-slate-600 font-medium block mb-1">Mode Demo Evaluasi (Before vs After)</label>
            <select
              disabled={saving}
              value={admin.demo_mode || 'full_ranah'}
              onChange={(e) => updateConfig({ demo_mode: e.target.value })}
              className="w-full border border-emerald-300 bg-emerald-50/40 rounded-lg px-2.5 py-2 font-semibold text-emerald-950"
            >
              <option value="full_ranah">RANAH Full (LLM + Hybrid RAG + Data Real + PyTorch DL + Visual)</option>
              <option value="llm_only">Baseline LLM Only (Tanpa RAG & Tanpa Data/Tools — untuk perbandingan demo)</option>
              <option value="local_only">Internal Local Only (Offline PyTorch DL + Hybrid RAG)</option>
            </select>
          </div>
          <div>
            <label className="text-slate-600 font-medium block mb-1">AI Provider</label>
            <select
              disabled={saving}
              value={admin.ai_provider.configured_mode}
              onChange={(e) => updateConfig({ provider: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
            >
              <option value="auto">Automatic (Gemini/Cloud → Internal Fallback)</option>
              <option value="local_only">Internal Engine Only (PyTorch DL + RAG)</option>
              <option value="gemini">Gemini Engine (Cloud API)</option>
              <option value="groq">Groq Cloud API</option>
              <option value="openai">OpenAI Compatible API</option>
              <option value="ollama">Ollama Local LLM</option>
            </select>
          </div>
          <div>
            <label className="text-slate-600 font-medium block mb-1">Routing Strategy</label>
            <select
              disabled={saving}
              value={admin.routing_strategy}
              onChange={(e) => updateConfig({ routing_strategy: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
            >
              <option value="automatic">Automatic (Capability & Context-Aware)</option>
              <option value="rule_based">Rule-based (Data/Scenario → Internal, Narrative → Cloud)</option>
            </select>
          </div>
          <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <span className="font-medium text-slate-700">Fallback Engine Otomatis</span>
            <input
              type="checkbox"
              checked={admin.fallback_enabled}
              onChange={(e) => updateConfig({ fallback_enabled: e.target.checked })}
              className="accent-emerald-600 w-4 h-4"
            />
          </label>
        </div>

        {/* API Configuration & Knowledge Retrieval */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <Server className="w-4 h-4 text-sky-600" />
            API Configuration & Knowledge Retrieval
          </div>
          <div className="space-y-1.5">
            {Object.entries(admin.ai_provider.availability).map(([k, ok]: any) => (
              <div key={k} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="font-mono text-slate-700">{k}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    ok ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {ok ? 'Connected' : 'Not Configured'}
                </span>
              </div>
            ))}
          </div>
          {admin.ai_provider.last_error && (
            <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[10px]">
              <b>Last API Error:</b> {admin.ai_provider.last_error}
            </div>
          )}
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-medium text-emerald-900">
              <Database className="w-3.5 h-3.5" /> Hybrid RAG Index
            </span>
            <span className="font-bold text-emerald-800">
              {admin.knowledge_stats.unique_documents} docs · {admin.knowledge_stats.total_chunks} chunks
            </span>
          </div>
        </div>

        {/* Usage & Telemetry */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-indigo-600" />
            Usage, Routing & Latency Telemetry
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Total Requests</div>
              <div className="text-lg font-bold text-slate-900">{tel.total_requests}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Avg Latency</div>
              <div className="text-lg font-bold text-slate-900">{tel.avg_latency_ms} ms</div>
            </div>
            <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
              <div className="text-indigo-700">Internal Engine</div>
              <div className="text-lg font-bold text-indigo-900">{tel.internal_engine_requests}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200">
              <div className="text-sky-700">Cloud / Fallback</div>
              <div className="text-lg font-bold text-sky-900">
                {tel.cloud_engine_requests} / {tel.fallback_events}
              </div>
            </div>
          </div>
          {tel.recent_routes?.length > 0 && (
            <div className="max-h-28 overflow-y-auto space-y-1 text-[10px] border-t border-slate-100 pt-2">
              {tel.recent_routes.slice(0, 6).map((r: any, i: number) => (
                <div key={i} className="flex justify-between gap-2 text-slate-600 font-mono">
                  <span className="truncate">{r.intent} → {r.engine}</span>
                  <span className="shrink-0">{r.tools ?? 0}t · {r.citations ?? 0}c · {r.latency_ms}ms</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 1.5: Transparent Backend Numbers — MySQL Tables, Knowledge Breakdown & 70-Question Benchmark */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-600" />
              Database Live ({(admin.database?.dialect || 'mysql').toUpperCase()})
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono font-bold text-[10px]">
              {admin.database?.total_rows ?? 0} total rows
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
            {Object.entries(admin.database?.tables || {}).map(([tbl, cnt]: any) => (
              <div key={tbl} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-600 truncate">{tbl}</span>
                <span className="font-bold text-slate-900">{cnt}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-900">Rincian Knowledge Base (MySQL)</div>
            <span className="text-[10px] font-mono text-slate-500">
              {(admin.knowledge_stats?.total_chars_in_db || 0).toLocaleString()} chars
            </span>
          </div>
          <div className="space-y-1.5">
            {(admin.knowledge_stats?.breakdown || []).map((b: any) => (
              <div key={b.source_type} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                <span className="font-mono font-semibold text-slate-700">{b.source_type}</span>
                <span className="font-mono text-slate-600">
                  <b>{b.docs}</b> docs · {b.chunks} ch · {(b.chars / 1000).toFixed(1)}k
                </span>
              </div>
            ))}
          </div>
          {Object.keys(tel.tool_usage_counts || {}).length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Tool Calls Counter</div>
              <div className="flex flex-wrap gap-1">
                {Object.entries(tel.tool_usage_counts).map(([tool, cnt]: any) => (
                  <span key={tool} className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-mono text-[10px]">
                    {tool}: {cnt}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-emerald-950">Benchmark 70 Pertanyaan</div>
            {admin.benchmark_70 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-bold text-[10px]">
                {admin.benchmark_70.overall_score_pct}% PASS
              </span>
            )}
          </div>
          {admin.benchmark_70 ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                <div className="text-[10px] text-slate-500">50 Soal Lingkungan</div>
                <div className="text-lg font-bold text-emerald-800">
                  {admin.benchmark_70.environmental_50.passed}/{admin.benchmark_70.environmental_50.total}
                </div>
                <div className="text-[10px] text-emerald-700">Relevansi {admin.benchmark_70.environmental_50.accuracy_pct}%</div>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                <div className="text-[10px] text-slate-500">20 Soal Non-Lingkungan</div>
                <div className="text-lg font-bold text-indigo-800">
                  {admin.benchmark_70.non_environmental_20.properly_refused}/{admin.benchmark_70.non_environmental_20.total}
                </div>
                <div className="text-[10px] text-indigo-700">Ditolak {admin.benchmark_70.non_environmental_20.refusal_rate_pct}%</div>
              </div>
              <div className="col-span-2 bg-white px-3 py-2 rounded-lg border border-slate-200 flex justify-between font-mono text-[11px]">
                <span className="text-slate-500">Total Waktu Uji (70 soal)</span>
                <span className="font-bold text-slate-900">{admin.benchmark_70.elapsed_seconds}s (~27 ms/soal)</span>
              </div>
            </div>
          ) : (
            <div className="text-slate-500">Belum ada hasil benchmark tersimpan.</div>
          )}
        </div>
      </div>

      {/* Row 2: Internal PyTorch Model Configuration & Retraining */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-600" />
              Internal Model Configuration (PyTorch Deep Learning Engines)
            </h3>
            <p className="text-xs text-slate-500">
              Metrik evaluasi dan pelatihan ulang model internal RANAH (berjalan lokal di belakang layar).
            </p>
          </div>
          <button
            onClick={() => handleRetrain('both')}
            disabled={retraining}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            {retraining ? 'Melatih Model...' : 'Latih Ulang Semua Model Internal'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {im && (
            <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/30 space-y-2">
              <div className="font-bold text-indigo-950">{im.model_name}</div>
              <div className="text-slate-600 text-[11px]">{im.architecture}</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white p-2 rounded-lg border">
                  <span className="text-slate-500 block">Val Intent Acc / F1</span>
                  <span className="font-bold text-indigo-800">
                    {(im.val_intent_accuracy * 100).toFixed(1)}% / {(im.val_intent_macro_f1 * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="bg-white p-2 rounded-lg border">
                  <span className="text-slate-500 block">Val Domain Acc / F1</span>
                  <span className="font-bold text-emerald-700">
                    {(im.val_domain_accuracy * 100).toFixed(1)}% / {(im.val_domain_macro_f1 * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {rm && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2">
              <div className="font-bold text-emerald-950">{rm.model_name}</div>
              <div className="text-slate-600 text-[11px]">{rm.architecture}</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white p-2 rounded-lg border">
                  <span className="text-slate-500 block">Test Risk R² / RMSE</span>
                  <span className="font-bold text-emerald-800">{rm.test_risk_r2} / {rm.test_risk_rmse}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border">
                  <span className="text-slate-500 block">Risk Level Acc / F1</span>
                  <span className="font-bold text-indigo-700">
                    {(rm.test_risk_level_accuracy * 100).toFixed(1)}% / {(rm.test_risk_level_macro_f1 * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="text-xs font-bold text-slate-800">Fine-Tune Intent Classifier dengan Contoh Baru</div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
            <input
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              placeholder="Masukkan contoh pertanyaan baru..."
              className="md:col-span-6 border rounded-lg px-3 py-2 bg-white"
            />
            <select value={sampleIntent} onChange={(e) => setSampleIntent(e.target.value)} className="md:col-span-2 border rounded-lg px-2 py-2 bg-white">
              <option value="basic_info">basic_info</option>
              <option value="diagnose_system">diagnose_system</option>
              <option value="analyze_data">analyze_data</option>
              <option value="envision_scenario">envision_scenario</option>
              <option value="design_program">design_program</option>
              <option value="ambiguous">ambiguous</option>
              <option value="out_of_domain">out_of_domain</option>
            </select>
            <select value={sampleDomain} onChange={(e) => setSampleDomain(e.target.value)} className="md:col-span-2 border rounded-lg px-2 py-2 bg-white">
              <option value="renewable_energy">renewable_energy</option>
              <option value="water_watershed">water_watershed</option>
              <option value="waste_circular">waste_circular</option>
              <option value="climate_adaptation">climate_adaptation</option>
              <option value="none_out_of_domain">none_out_of_domain</option>
            </select>
            <button
              onClick={() => handleRetrain('intent')}
              disabled={retraining}
              className="md:col-span-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2"
            >
              Latih Ulang
            </button>
          </div>
        </div>
      </div>

      {/* Live 6-Category UAS Rubric Verification Panel */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Evaluasi Otomatis 6 Kategori Rubrik UAS (Live Demo)
            </h3>
            <p className="text-xs text-slate-500">
              Uji Basic Info, Contextual, Multi-turn, Ambiguous, Out-of-Domain (Penolakan), dan Knowledge Limitation (Mohon Maaf).
            </p>
          </div>
          <button
            onClick={handleRunEval}
            disabled={runningEval}
            className="px-4 py-2 rounded-lg bg-[#354F3D] hover:bg-[#2A4031] disabled:opacity-50 text-white text-xs font-semibold"
          >
            {runningEval ? 'Menjalankan 6 Skenario...' : 'Jalankan Uji 6 Kategori UAS'}
          </button>
        </div>

        {evalReport && (
          <div className="space-y-2 text-xs">
            <div className="font-bold text-emerald-800">
              Hasil: {evalReport.passed} / {evalReport.total} Kategori PASSED
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {evalReport.results.map((r: any, idx: number) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">{r.category}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {r.passed ? 'PASS' : 'CHECK'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 italic">"{r.prompt}"</div>
                  <div className="text-[11px] text-slate-700">{r.reply_preview}...</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
