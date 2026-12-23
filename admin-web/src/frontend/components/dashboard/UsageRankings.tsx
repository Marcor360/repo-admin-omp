import { Link } from 'react-router';
import type { CongregationUsage, UsageMetrics } from '../../../shared/contracts/metrics';
import { formatRelative, pluralize } from '../../utils/formatMetrics';
import { RankingBars } from '../charts/RankingBars';
import { SectionCard } from '../ui/SectionCard';

const VISIBLE = 8;

/** Sin mediciones por hora, se ordena por las personas que entraron en 30 días. */
function rankByUsage({ congregations, measuredSince }: UsageMetrics) {
  const valueOf = (item: CongregationUsage) => (measuredSince ? item.personHours : item.active30d);
  return congregations
    .map((item) => ({ id: item.id, name: item.name, value: valueOf(item), to: `/congregations/${item.id}` }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, VISIBLE);
}

export function UsageRankings({ usage }: { usage: UsageMetrics }) {
  const ranking = rankByUsage(usage);
  const recent = usage.congregations
    .filter(({ lastActivityAt }) => lastActivityAt !== null)
    .sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0))
    .slice(0, VISIBLE);

  return (
    <div className="detail-grid">
      <SectionCard
        title="Congregaciones con más uso"
        description={usage.measuredSince ? `Últimos ${usage.days} días. Cada persona activa en una hora cuenta como una sesión.` : 'Personas que entraron en los últimos 30 días.'}
      >
        {ranking.length > 0 ? (
          <RankingBars
            items={ranking}
            formatValue={(value) => (usage.measuredSince ? pluralize(value, 'sesión', 'sesiones') : pluralize(value, 'persona', 'personas'))}
          />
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
