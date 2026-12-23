import { useCallback, type CSSProperties } from 'react';
import { useResource } from '../../hooks/useResource';
import { getUsageMetrics } from '../../services/metrics.service';
import type { Congregation } from '../../types/congregation.types';
import { PLAN_COLORS, PLAN_LABELS, PLAN_PRICES_MXN, PLAN_USER_LIMITS } from '../../types/congregation.types';
import type { CongregationStats } from '../../types/stats.types';
import type { AppUser } from '../../types/user.types';
import { formatDate } from '../../utils/formatDate';
import { formatMoney, formatRelative } from '../../utils/formatMetrics';
import { getUserDisplayName } from '../../utils/userDisplay';
import { ProgressBar } from '../ui/ProgressBar';
import { SectionCard } from '../ui/SectionCard';
import { StatCard } from '../ui/StatCard';

const USAGE_DAYS = 30;

interface CongregationSummaryProps {
  congregation: Congregation;
  stats: CongregationStats;
  activeUsers: AppUser[];
}

function PlanCapacity({ congregation, used }: { congregation: Congregation; used: number }) {
  const { planKey } = congregation;
  const limit = PLAN_USER_LIMITS[planKey];
  const percent = Math.min(100, Math.round((used / limit) * 100));
  const tone = percent >= 90 ? 'danger' : percent >= 70 ? 'warning' : 'primary';
  return (
    <SectionCard
      title="Capacidad del plan"
      description={`${formatMoney(PLAN_PRICES_MXN[planKey])} al mes`}
      action={<span className="plan-badge" style={{ '--plan-color': PLAN_COLORS[planKey] } as CSSProperties}>{PLAN_LABELS[planKey]}</span>}
    >
      <ProgressBar value={percent} tone={tone} label={`${used} de ${limit} usuarios activos, ${Math.max(0, limit - used)} disponibles`} />
    </SectionCard>
  );
}

export function CongregationSummary({ congregation, stats, activeUsers }: CongregationSummaryProps) {
  const usage = useResource(useCallback(() => getUsageMetrics(USAGE_DAYS), []));
  const row = usage.data?.congregations.find(({ id }) => id === congregation.id);
  const usageValue = (value?: string | number) => value ?? (usage.error ? 'Sin datos' : '…');
  const leaderName = (uid?: string | null) => getUserDisplayName(activeUsers.find((user) => user.id === uid));

  const details: [string, string][] = [
    ['Ubicación', [congregation.city, congregation.state, congregation.country].filter(Boolean).join(', ') || 'Sin ubicación'],
    ['Circuito', congregation.circuit || 'Sin circuito'],
    ['Dominio de correo', congregation.domain ? `@${congregation.domain}` : 'Sin dominio'],
    ['Coordinador', leaderName(congregation.leadership?.coordinatorUserId)],
    ['Secretario', leaderName(congregation.leadership?.secretaryUserId)],
    ['Creada', formatDate(congregation.createdAt)],
    ['Última actualización', formatDate(congregation.updatedAt)],
  ];

  return (
    <div className="page-stack">
      <div className="stats-grid stats-grid--4">
        <StatCard label="Última sesión" value={usageValue(row && formatRelative(row.lastActivityAt))} />
        <StatCard label="Entraron esta semana" value={usageValue(row?.active7d)} hint="Personas, últimos 7 días" />
        <StatCard
          label="Sesiones"
          value={usage.data && !usage.data.measuredSince ? 'Sin medir' : usageValue(row?.personHours)}
          hint={`Últimos ${USAGE_DAYS} días`}
        />
        <StatCard
          label="Usuarios activos"
          value={stats.activeUsers}
          hint={`Administradores: ${stats.admins}, supervisores: ${stats.supervisors}, inactivos: ${stats.inactiveUsers}`}
        />
      </div>
      <PlanCapacity congregation={congregation} used={stats.activeUsers} />
      <SectionCard title="Datos generales">
        <dl className="details-list details-list--grid">
          {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </SectionCard>
    </div>
  );
}
