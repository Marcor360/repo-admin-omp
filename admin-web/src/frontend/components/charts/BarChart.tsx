import { useState } from 'react';

export interface BarDatum {
  key: string;
  /** Texto completo para el detalle y la tabla accesible. */
  label: string;
  /** Texto corto del eje; vacío para omitirlo. */
  axisLabel?: string;
  value: number;
}

interface BarChartProps {
  data: BarDatum[];
  title: string;
  formatValue: (value: number) => string;
}

export function BarChart({ data, title, formatValue }: BarChartProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const max = Math.max(...data.map(({ value }) => value), 1);
  const peak = data.reduce((best, item) => (item.value > best.value ? item : best), data[0]);
  const shown = data.find(({ key }) => key === activeKey) ?? peak;

  return (
    <figure className="bar-chart">
      <figcaption className="bar-chart-readout" aria-live="polite">
        <strong>{formatValue(shown.value)}</strong>
        <span>{shown.label}{shown === peak && !activeKey ? ' (máximo)' : ''}</span>
      </figcaption>
      <div className="bar-chart-plot" role="group" aria-label={title} onMouseLeave={() => setActiveKey(null)}>
        {data.map(({ key, label, value }) => (
          <button
            key={key}
            type="button"
            className={`bar-chart-column${key === shown.key ? ' is-active' : ''}`}
            aria-label={`${label}: ${formatValue(value)}`}
            onMouseEnter={() => setActiveKey(key)}
            onFocus={() => setActiveKey(key)}
            onBlur={() => setActiveKey(null)}
          >
            <span className="bar-chart-bar" style={{ height: `${(value / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="bar-chart-axis" aria-hidden="true">
        {data.map(({ key, axisLabel }) => <span key={key}>{axisLabel}</span>)}
      </div>
    </figure>
  );
}
