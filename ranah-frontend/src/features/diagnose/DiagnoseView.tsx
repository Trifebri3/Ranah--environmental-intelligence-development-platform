import { useEffect, useState } from 'react';
import { GitFork, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import { SystemsMapCanvas } from '../../components/graphs/SystemsMapCanvas';

export function DiagnoseView() {
  const [maps, setMaps] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [domain, setDomain] = useState('renewable_energy');
  const [mapType, setMapType] = useState('DPSIR');
  const [savingMsg, setSavingMsg] = useState('');

  const loadMaps = async () => {
    const list = await api.listSystemMaps();
    setMaps(list);
    if (list.length > 0 && !selected) setSelected(list[0]);
  };

  useEffect(() => {
    loadMaps();
  }, []);

  const handleGenerate = async () => {
    const created = await api.generateSystemMap(domain, mapType);
    setMaps((prev) => [created, ...prev]);
    setSelected(created);
  };

  const handleSave = async (nodes: any[], edges: any[]) => {
    if (!selected) return;
    await api.updateSystemMap(selected.id, nodes, edges, selected.title);
    setSavingMsg('Perubahan peta sistem berhasil disimpan ke database!');
    setTimeout(() => setSavingMsg(''), 3000);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <GitFork className="w-5 h-5 text-emerald-600" />
            Module 02 — Pemetaan Sistem & Akar Masalah (DPSIR & Problem Tree)
          </h2>
          <p className="text-xs text-slate-500">
            Bangun dan edit peta sistem DPSIR / Problem Tree secara interaktif. Node dapat digeser, dihubungkan, dan disimpan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center text-xs">
          <select value={domain} onChange={(e) => setDomain(e.target.value)} className="border rounded-lg px-2.5 py-1.5">
            <option value="renewable_energy">Energi Surya Desa</option>
            <option value="water_watershed">Konservasi DAS & Air</option>
            <option value="waste_circular">Sampah & Ekonomi Sirkular</option>
            <option value="climate_adaptation">Adaptasi Iklim Pesisir</option>
          </select>
          <select value={mapType} onChange={(e) => setMapType(e.target.value)} className="border rounded-lg px-2.5 py-1.5">
            <option value="DPSIR">DPSIR Framework</option>
            <option value="PROBLEM_TREE">Problem Tree</option>
          </select>
          <button
            onClick={handleGenerate}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Generate Map
          </button>
        </div>
      </div>

      {savingMsg && (
        <div className="text-xs px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
          {savingMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 bg-white p-3 rounded-xl border border-slate-200 space-y-2">
          <div className="text-xs font-bold uppercase text-slate-500">Daftar System Maps</div>
          {maps.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelected(m)}
              className={`w-full text-left p-2.5 rounded-lg border text-xs transition ${
                selected?.id === m.id
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="text-[10px] uppercase text-emerald-700 font-bold">{m.map_type}</div>
              <div className="truncate">{m.title}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-9">
          {selected && <SystemsMapCanvas graph={selected.graph} height={470} onSave={handleSave} />}
        </div>
      </div>
    </div>
  );
}
