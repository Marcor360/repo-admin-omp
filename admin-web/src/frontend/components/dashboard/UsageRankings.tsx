import { useState } from 'react';
import { Link } from 'react-router';
import type { CongregationUsage, UsageMetrics } from '../../../shared/contracts/metrics';
import { formatRelative, pluralize } from '../../utils/formatMetrics';
import { RankingBars } from '../charts/RankingBars';
import { SectionCard } from '../ui/SectionCard';
import { Select } from '../ui/Select';

const VISIBLE = 8;

type Period = 'active24h' | 'active7d' | 'active30d';

const PERIODS: { value: Period; label: string }[] = [
  { value: 'active24h', label: 'Últimas 24 horas' },
  { value: 'active7d', label: 'Últimos 7 días' },
  { value: 'active30d', label: 'Últimos 30 días' },
];

const rankByUsage = (congregations: CongregationUsage[], period: Period) =>
  congregations
    .map((item) => ({ id: item.id, name: item.name, value: item[period], to: `/congregations/${item.id}` }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, VISIBLE);

export function UsageRankings({ usage }: { usage: UsageMetrics }) {
  const [period, setPeriod] = useState<Period>('active30d');
  const ranking = rankByUsage(usage.congregations, period);
  const recent = usage.congregations
    .filter(({ lastActivityAt }) => lastActivityAt !== null)
    .sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0))
    .slice(0, VISIBLE);

  return (
    <div className="detail-grid">
      <SectionCard
        title="Congregaciones con más uso"
        description="Personas que entraron en el periodo."
        action={(
          <Select id="usage-period" aria-label="Periodo" value={period} options={PERIODS}
            onChange={(event) => setPeriod(event.target.value as Period)} />
        )}
      >
        {ranking.length > 0 ? (
          <RankingBars items={ranking} formatValue={(value) => pluralize(value, 'persona', 'personas')} />
        ) : <p className="form-note">Ninguna congregación ha usado OMP en este periodo.</p>}
      </SectionCard>
      <SectionCard title="Últimas congregaciones con sesión" description="Según la actividad más reciente de sus cuentas.">
        {recent.length > 0 ? (
          <ul className="plain-list">
            {recent.map(({ id, name, lastActivityAt, active7d }) => (
              <li key={id}>
                <div>
                  <Link to={`/congregations/${id}`}>{name}</Link>
                  <small>{pluralize(active7d, 'persona', 'personas')} en los últimos 7 días</small>
                </div>
                <time dateTime={new Date(lastActivityAt ?? 0).toISOString()}>{formatRelative(lastActivityAt)}</time>
              </li>
            ))}
          </ul>
        ) : <p className="form-note">Todavía no hay sesiones.</p>}
      </SectionCard>
    </div>
  );
}
