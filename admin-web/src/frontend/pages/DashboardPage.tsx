import { useCallback, useState } from 'react';
import { USAGE_RANGES, type UsageRange } from '../../shared/contracts/metrics';
import { AttentionList, findAttentionItems } from '../components/dashboard/AttentionList';
import { MaintenanceCard } from '../components/dashboard/MaintenanceCard';
import { UsageCharts } from '../components/dashboard/UsageCharts';
import { UsageRankings } from '../components/dashboard/UsageRankings';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { SectionCard } from '../components/ui/SectionCard';
import { Select } from '../components/ui/Select';
import { StatCard } from '../components/ui/StatCard';
import { useResource } from '../hooks/useResource';
import { getBillingMetrics, getUsageMetrics } from '../services/metrics.service';
import { getGlobalStats } from '../services/stats.service';
import { formatMoney } from '../utils/formatMetrics';

export function DashboardPage() {
  const [days, setDays] = useState<UsageRange>(30);
  const stats = useResource(getGlobalStats);
  const billing = useResource(getBillingMetrics);
  const usage = useResource(useCallback(() => getUsageMetrics(days), [days]));

  const resources = [stats, billing, usage];
  const reloadAll = () => resources.forEach(({ reload }) => reload());
  const error = resources.find((resource) => resource.error)?.error;
  const loading = resources.some((resource) => resource.loading);
  const activePeople = (window: 'active24h' | 'active7d') =>
    usage.data?.congregations.reduce((total, congregation) => total + congregation[window], 0) ?? '…';

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <h1>Inicio</h1>
          <p>Cómo van las congregaciones, su uso y sus pagos.</p>
        </div>
        <div className="toolbar">
          <Select
            id="usage-range"
            aria-label="Periodo de las métricas de uso"
            value={String(days)}
            onChange={(event) => setDays(Number(event.target.value) as UsageRange)}
            options={USAGE_RANGES.map((range) => ({ label: `Últimos ${range} días`, value: String(range) }))}
          />
          <Button type="button" variant="secondary" disabled={loading} onClick={reloadAll}>
            {loading ? 'Actualizando…' : 'Actualizar'}
          </Button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={reloadAll} /> : null}

      <div className="stats-grid">
        <StatCard
          label="Congregaciones activas"
          value={stats.data?.activeCongregations ?? '…'}
          hint={stats.data ? `${stats.data.totalCongregations} en total` : undefined}
        />
        <StatCard
          label="Usuarios activos"
          value={stats.data?.activeUsers ?? '…'}
          hint={stats.data ? `${stats.data.inactiveUsers} inactivos` : undefined}
        />
        <StatCard label="Entraron hoy" value={activePeople('active24h')} hint="Últimas 24 horas" />
        <StatCard label="Entraron esta semana" value={activePeople('active7d')} hint="Últimos 7 días" />
        <StatCard
          label="Ingreso mensual"
          value={billing.data ? formatMoney(billing.data.monthlyRevenueMxn) : '…'}
          hint={billing.data?.lateRevenueMxn ? `${formatMoney(billing.data.lateRevenueMxn)} atrasados` : 'Planes al corriente'}
        />
      </div>

      {usage.data ? (
        <>
          <UsageRankings usage={usage.data} />
          <UsageCharts usage={usage.data} />
        </>
      ) : usage.loading ? <LoadingState label="Cargando el uso..." /> : null}

      {usage.data && billing.data ? (
        <SectionCard title="Requiere atención" description="Pagos atrasados, planes casi llenos y congregaciones sin uso.">
          <AttentionList items={findAttentionItems(usage.data, billing.data)} />
        </SectionCard>
      ) : null}

      <MaintenanceCard />
    </section>
  );
}
