import { useEffect, useState } from 'react';
import { Compass, AlertTriangle, Play } from 'lucide-react';
import { api } from '../../services/api';
import { EChartBox } from '../../components/visualization/EChartBox';

export function EnvisionView() {
  const [domain, setDomain] = useState('renewable_energy');
  const [profileType, setProfileType] = useState('Water-Stressed Village');
  const [horizon, setHorizon] = useState(5);
  const [pltsKw, setPltsKw] = useState(35);
  const [wasteDelta, setWasteDelta] = useState(25);
  const [forestDelta, setForestDelta] = useState(10);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runSim = async () => {
    setLoading(true);
    try {
      const data = await api.simulateScenario({
        domain,
        profile_type: profileType,
        horizon_years: horizon,
        intervention_strength: Math.min(1, (pltsKw / 60 + wasteDelta / 50 + forestDelta / 25) / 2.2),
        deltas: {
          renewable_capacity_kw: pltsKw,
          waste_managed_pct: wasteDelta,
          forest_cover_pct: forestDelta,
          outage_hours: -Math.round(pltsKw * 0.2),
        },
      });
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSim();
  }, []);

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-600" />
            Module 04 — Simulasi Skenario & Emerging Issue Radar
          </h2>
          <p className="text-xs text-slate-500">
            Uji skenario intervensi untuk memproyeksikan perubahan risiko lingkungan dan mengidentifikasi risiko turunan jangka panjang.
          </p>
        </div>
        <button
          onClick={runSim}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5" />
          {loading ? 'Mensimulasikan...' : 'Jalankan Simulasi'}
        </button>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-white p-4 rounded-xl border border-slate-200 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Domain Isu</label>
          <select value={domain} onChange={(e) => setDomain(e.target.value)} className="w-full border rounded-lg p-2">
            <option value="renewable_energy">Energi Surya Desa</option>
            <option value="water_watershed">Konservasi DAS & Air</option>
            <option value="waste_circular">Sampah & Ekonomi Sirkular</option>
          </select>
        </div>
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Profil Wilayah</label>
          <select value={profileType} onChange={(e) => setProfileType(e.target.value)} className="w-full border rounded-lg p-2">
            <option>Water-Stressed Village</option>
            <option>Coastal Village</option>
            <option>Agricultural Village</option>
            <option>Highland Village</option>
            <option>Mixed Rural Settlement</option>
          </select>
        </div>
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Tambah PLTS: +{pltsKw} kW</label>
          <input type="range" min={0} max={80} value={pltsKw} onChange={(e) => setPltsKw(+e.target.value)} className="w-full accent-emerald-600" />
        </div>
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Kelola Sampah: +{wasteDelta}%</label>
          <input type="range" min={0} max={60} value={wasteDelta} onChange={(e) => setWasteDelta(+e.target.value)} className="w-full accent-emerald-600" />
        </div>
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Tutupan Hutan: +{forestDelta}% (Horizon {horizon} thn)</label>
          <input type="range" min={0} max={30} value={forestDelta} onChange={(e) => setForestDelta(+e.target.value)} className="w-full accent-emerald-600" />
        </div>
      </div>

      {result && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-rose-800 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" /> Estimasi Risiko Baseline
              </div>
              <div className="text-3xl font-bold text-rose-950 mt-1">
                {result.dl_prediction.baseline.environmental_risk_score}
              </div>
              <div className="text-xs text-rose-700">
                Level: {result.dl_prediction.baseline.risk_level} · Sustainability: {result.dl_prediction.baseline.sustainability_index}
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" /> Estimasi Pasca Intervensi
              </div>
              <div className="text-3xl font-bold text-emerald-950 mt-1">
                {result.dl_prediction.after_intervention.environmental_risk_score}
              </div>
              <div className="text-xs text-emerald-700">
                Level: {result.dl_prediction.after_intervention.risk_level} · Sustainability: {result.dl_prediction.after_intervention.sustainability_index}
              </div>
            </div>
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-sky-800">Dampak Bersih Intervensi</div>
              <div className="text-3xl font-bold text-sky-950 mt-1">
                -{result.dl_prediction.risk_reduction} <span className="text-sm font-medium">poin risiko</span>
              </div>
              <div className="text-xs text-sky-700">
                Sustainability naik +{result.dl_prediction.sustainability_gain} poin
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white p-4 rounded-xl border border-slate-200">
              <EChartBox chart={result.fcm.chart} height={300} />
              <div className="mt-2 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg">
                <b>Catatan Ketidakpastian & Asumsi:</b> {result.fcm.uncertainty_note}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Emerging Issue Radar (Risiko Turunan)
              </div>
              {result.fcm.emerging_issue_radar.map((ei: any, idx: number) => (
                <div key={idx} className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-bold text-amber-950">{ei.emerging_issue}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-semibold shrink-0">
                      {Math.round(ei.confidence * 100)}%
                    </span>
                  </div>
                  <div className="text-slate-700"><b>Pemicu:</b> {ei.triggering_factor}</div>
                  <div className="text-slate-700"><b>Jalur Kausal:</b> {ei.causal_pathway}</div>
                  <div className="text-emerald-800"><b>Indikator Pantau:</b> {ei.suggested_monitoring_indicator}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
