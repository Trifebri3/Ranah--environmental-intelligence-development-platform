import { useEffect, useState } from 'react';
import { BarChart3, AlertCircle, Layers } from 'lucide-react';
import { api } from '../../services/api';
import { DatasetItem } from '../../types/ranah';
import { EChartBox } from '../../components/visualization/EChartBox';

export function AnalyzeView() {
  const [datasets, setDatasets] = useState<DatasetItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [analysis, setAnalysis] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.listDatasets().then((list) => {
      setDatasets(list);
      if (list.length > 0) setSelectedId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    api.analyzeDataset(selectedId)
      .then(setAnalysis)
      .finally(() => setLoading(false));
  }, [selectedId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600" />
            Module 03 — Environmental Data Intelligence
          </h2>
          <p className="text-xs text-slate-500">
            Profiling statistik, korelasi Pearson, segmentasi K-Means, dan deteksi anomali Isolation Forest secara nyata.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white font-medium"
        >
          {datasets.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.row_count} rows · {d.provenance})
            </option>
          ))}
        </select>
      </div>

      {loading && <div className="text-sm text-emerald-700 font-medium">Menjalankan pipeline analisis data...</div>}

      {analysis && !loading && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Total Observasi</div>
              <div className="text-2xl font-bold text-slate-900">{analysis.profile.rows}</div>
              <div className="text-[11px] text-emerald-700 font-medium">Label: {analysis.profile.provenance}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Jumlah Variabel</div>
              <div className="text-2xl font-bold text-slate-900">{analysis.profile.columns}</div>
              <div className="text-[11px] text-slate-500">{analysis.profile.numeric_columns.length} numerik</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Klaster K-Means</div>
              <div className="text-2xl font-bold text-indigo-700">{analysis.clustering.n_clusters}</div>
              <div className="text-[11px] text-slate-500">Segmentasi kerentanan</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/40">
              <div className="text-xs text-amber-800">Anomali Terdeteksi</div>
              <div className="text-2xl font-bold text-amber-900">{analysis.anomalies.anomalies_detected}</div>
              <div className="text-[11px] text-amber-700">Isolation Forest (2%)</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {analysis.profile.profile_chart && (
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <EChartBox chart={analysis.profile.profile_chart} height={290} />
              </div>
            )}
            {analysis.clustering.chart && (
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <EChartBox chart={analysis.clustering.chart} height={290} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-600" />
                Korelasi Pearson Terkuat
              </div>
              <div className="space-y-2 text-xs">
                {analysis.correlations.top_correlations.map((c: any, i: number) => (
                  <div key={i} className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="font-mono text-slate-700">{c.var_a} ↔ {c.var_b}</span>
                    <span className={`font-bold px-2 py-0.5 rounded ${c.pearson_r < 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      r = {c.pearson_r} ({c.direction})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 overflow-x-auto">
              <div className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Top Anomali Lingkungan (Isolation Forest)
              </div>
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5">Desa</th>
                    <th className="py-1.5">Tanggal</th>
                    <th className="py-1.5">Hujan (mm)</th>
                    <th className="py-1.5">Padam (jam)</th>
                    <th className="py-1.5">Skor Anomali</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.anomalies.top_anomalies.slice(0, 7).map((a: any, i: number) => (
                    <tr key={i} className="border-b border-slate-100">
                      <td className="py-1.5 font-medium">{a.village_name || a.village_id || `Row ${i + 1}`}</td>
                      <td className="py-1.5 text-slate-500">{a.date || '-'}</td>
                      <td className="py-1.5">{a.rainfall_mm ?? '-'}</td>
                      <td className="py-1.5">{a.outage_hours ?? '-'}</td>
                      <td className="py-1.5 font-mono font-bold text-amber-700">{a.anomaly_score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
