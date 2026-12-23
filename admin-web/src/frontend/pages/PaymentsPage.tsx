import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { BillingSituation, CongregationBillingRow, PaymentEvent } from '../../shared/contracts/metrics';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { SectionCard } from '../components/ui/SectionCard';
import { Select } from '../components/ui/Select';
import { StatCard } from '../components/ui/StatCard';
import { useResource } from '../hooks/useResource';
import { getBillingMetrics } from '../services/metrics.service';
import { PLAN_LABELS } from '../types/congregation.types';
import { formatDate } from '../utils/formatDate';
import { formatMoney } from '../utils/formatMetrics';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

/** En el orden en que conviene revisarlas. */
const SITUATIONS: Record<BillingSituation, { label: string; tone: Tone }> = {
  late: { label: 'Pago atrasado', tone: 'danger' },
  pending: { label: 'Falta suscribirse', tone: 'warning' },
  paying: { label: 'Al corriente', tone: 'success' },
  exempt: { label: 'Exenta', tone: 'info' },
  disabled: { label: 'Sin cobro', tone: 'neutral' },
};
const SITUATION_ORDER = Object.keys(SITUATIONS) as BillingSituation[];

const PAYMENT_STATUSES: Record<string, { label: string; tone: Tone }> = {
  paid: { label: 'Pagado', tone: 'success' },
  payment_failed: { label: 'Falló', tone: 'danger' },
  payment_action_required: { label: 'Requiere acción', tone: 'warning' },
};

function nextDate({ situation, nextPaymentAt, exemptUntil }: CongregationBillingRow): string {
  if (situation === 'exempt') return exemptUntil ? `Exenta hasta ${formatDate(new Date(exemptUntil))}` : 'Exención sin vencimiento';
  if (situation === 'disabled' || nextPaymentAt === null) return '—';
  return formatDate(new Date(nextPaymentAt));
}

function BillingTable({ rows }: { rows: CongregationBillingRow[] }) {
  if (rows.length === 0) return <EmptyState title="Ninguna congregación en esta situación" />;
  return (
    <div className="table-wrap">
      <table className="responsive-table">
        <thead>
          <tr><th>Congregación</th><th>Situación</th><th>Plan</th><th>Precio al mes</th><th>Usuarios</th><th>Próximo cobro</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td data-label="Congregación"><Link className="table-link" to={`/congregations/${row.id}`}>{row.name}</Link></td>
              <td data-label="Situación"><Badge tone={SITUATIONS[row.situation].tone}>{SITUATIONS[row.situation].label}</Badge></td>
              <td data-label="Plan">{PLAN_LABELS[row.planKey]}</td>
              <td data-label="Precio al mes">{formatMoney(row.priceMxn)}</td>
              <td data-label="Usuarios">{row.activeUsers} de {row.userLimit}</td>
              <td data-label="Próximo cobro">{nextDate(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PaymentsTable({ payments }: { payments: PaymentEvent[] }) {
  if (payments.length === 0) return <EmptyState title="Sin pagos registrados" description="Aquí aparecerán los cobros de Stripe." />;
  return (
    <div className="table-wrap">
      <table className="responsive-table">
        <thead>
          <tr><th>Fecha</th><th>Congregación</th><th>Resultado</th><th>Importe</th><th>Factura</th></tr>
        </thead>
        <tbody>
          {payments.map((payment) => {
            const status = PAYMENT_STATUSES[payment.status] ?? { label: payment.status, tone: 'neutral' as Tone };
            return (
              <tr key={payment.id}>
                <td data-label="Fecha">{formatDate(new Date(payment.createdAt))}</td>
                <td data-label="Congregación">{payment.congregationName}</td>
                <td data-label="Resultado"><Badge tone={status.tone}>{status.label}</Badge></td>
                <td data-label="Importe">{payment.amount === null ? '—' : `$${payment.amount.toLocaleString('es-MX')} ${payment.currency}`}</td>
                <td data-label="Factura">
                  {payment.invoiceUrl ? <a className="table-link" href={payment.invoiceUrl} target="_blank" rel="noreferrer">Ver en Stripe</a> : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PaymentsPage() {
  const { data, loading, error, reload } = useResource(getBillingMetrics);
  const [situation, setSituation] = useState<BillingSituation | ''>('');

  const rows = useMemo(
    () => (data?.congregations ?? [])
      .filter((row) => !situation || row.situation === situation)
      .sort((a, b) => SITUATION_ORDER.indexOf(a.situation) - SITUATION_ORDER.indexOf(b.situation) || a.name.localeCompare(b.name, 'es')),
    [data, situation],
  );

  if (!data) return error ? <ErrorState message={error} onRetry={reload} /> : <LoadingState label="Cargando pagos..." />;

  const count = (value: BillingSituation) => data.congregations.filter((row) => row.situation === value).length;

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <h1>Pagos</h1>
          <p>Situación de cobro de cada congregación y pagos recibidos por Stripe.</p>
        </div>
        <Button type="button" variant="secondary" disabled={loading} onClick={reload}>{loading ? 'Actualizando…' : 'Actualizar'}</Button>
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : null}

      <div className="stats-grid stats-grid--4">
        <StatCard label="Ingreso mensual" value={formatMoney(data.monthlyRevenueMxn)} hint={`${count('paying')} al corriente`} />
        <StatCard label={`Cobrado en ${data.paymentsDays} días`} value={formatMoney(data.collectedMxn)} hint="Pagos confirmados por Stripe" />
        <StatCard label="Atrasado al mes" value={formatMoney(data.lateRevenueMxn)} tone={data.lateRevenueMxn > 0 ? 'danger' : 'neutral'} hint={`${count('late')} con pago atrasado`} />
        <StatCard label="No pagan" value={count('exempt') + count('disabled')} hint={`Exentas: ${count('exempt')}, sin cobro: ${count('disabled')}`} />
      </div>

      <SectionCard
        title="Congregaciones"
        action={(
          <Select id="billing-situation" aria-label="Filtrar por situación" value={situation}
            onChange={(event) => setSituation(event.target.value as BillingSituation | '')}
            options={[{ label: 'Todas las situaciones', value: '' }, ...SITUATION_ORDER.map((value) => ({ label: SITUATIONS[value].label, value }))]} />
        )}
      >
        <BillingTable rows={rows} />
      </SectionCard>

      <SectionCard title="Historial de pagos" description={`Últimos ${data.paymentsDays} días.`}>
        <PaymentsTable payments={data.payments} />
      </SectionCard>
    </section>
  );
}
