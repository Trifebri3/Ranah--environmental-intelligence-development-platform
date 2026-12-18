import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { ChartPayload } from '../../types/ranah';

interface Props {
  chart: ChartPayload;
  height?: number;
}

const PALETTE = ['#354F3D', '#71899B', '#D8B98A', '#B96D61', '#79947B'];

export function EChartBox({ chart, height = 280 }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !chart) return;
    const instance = echarts.init(ref.current);
    instance.setOption({
      color: PALETTE,
      title: {
        text: chart.title,
        textStyle: { fontSize: 13, fontWeight: 600, color: '#0f172a' },
        left: 0,
      },
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 40, left: 42, right: 18, bottom: 42 },
      xAxis: {
        type: 'category',
        data: chart.categories,
        axisLabel: { fontSize: 10, interval: 0, rotate: chart.categories.length > 4 ? 14 : 0 },
      },
      yAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      series: chart.series.map((s) => ({
        name: s.name,
        type: chart.type,
        smooth: chart.type === 'line',
        barMaxWidth: 32,
        data: s.data,
      })),
    });

    const onResize = () => instance.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      instance.dispose();
    };
  }, [chart]);

  return <div ref={ref} style={{ width: '100%', height }} />;
}
