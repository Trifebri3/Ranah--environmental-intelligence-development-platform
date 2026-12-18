import { useState } from 'react';
import { BarChart3, GitFork, Compass } from 'lucide-react';
import { AnalyzeView } from '../analyze/AnalyzeView';
import { DiagnoseView } from '../diagnose/DiagnoseView';
import { EnvisionView } from '../envision/EnvisionView';

type SubTab = 'data' | 'sistem' | 'skenario';

export function AnalysisHubView() {
  const [sub, setSub] = useState<SubTab>('data');

  const tabs: { id: SubTab; label: string; icon: any }[] = [
    { id: 'data', label: 'Analisis Data Wilayah', icon: BarChart3 },
    { id: 'sistem', label: 'Pemetaan Sistem (DPSIR / Problem Tree)', icon: GitFork },
    { id: 'skenario', label: 'Skenario & Emerging Issue Radar', icon: Compass },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-[#E9E3D8] w-fit">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = sub === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSub(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-[#E7EDE5] text-[#354F3D]'
                  : 'text-[#4E5E53] hover:bg-[#F8F7F2]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {sub === 'data' && <AnalyzeView />}
      {sub === 'sistem' && <DiagnoseView />}
      {sub === 'skenario' && <EnvisionView />}
    </div>
  );
}
