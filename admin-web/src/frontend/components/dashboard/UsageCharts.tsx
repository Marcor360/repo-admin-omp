import type { UsageMetrics } from '../../../shared/contracts/metrics';
import { formatDay, formatHour, pluralize } from '../../utils/formatMetrics';
import { BarChart } from '../charts/BarChart';
import { SectionCard } from '../ui/SectionCard';

const formatSessions = (value: number) => pluralize(value, 'sesión', 'sesiones');

export function UsageCharts({ usage }: { usage: UsageMetrics }) {
  const { byHour, byDay, days, measuredSince } = usage;
  if (!measuredSince) {
    return (
      <SectionCard title="Horas y días más activos">
        <p className="form-note">
          Aún no hay mediciones. OMP empieza a contar el uso por hora cuando se despliega su nueva función; no existe
          historial anterior.
        </p>
      </SectionCard>
    );
  }

  const axisStep = Math.ceil(days / 7);
  const since = `Mide desde el ${formatDay(measuredSince)}`;
  return (
    <div className="detail-grid">
      <SectionCard title="Horas más activas" description={`${since}, hora de México.`}>
        <BarChart
          title="Sesiones por hora del día"
          formatValue={formatSessions}
          data={byHour.map((value, hour) => ({
            key: String(hour),
            label: `${formatHour(hour)} a ${formatHour((hour + 1) % 24)}`,
            axisLabel: hour % 6 === 0 ? formatHour(hour) : undefined,
            value,
          }))}
        />
      </SectionCard>
      <SectionCard title="Uso por día" description={`${since}.`}>
        <BarChart
          title="Sesiones por día"
          formatValue={formatSessions}
          data={byDay.map(({ date, personHours }, index) => ({
            key: date,
            label: formatDay(date),
            axisLabel: index % axisStep === 0 ? formatDay(date) : undefined,
            value: personHours,
          }))}
        />
      </SectionCard>
    </div>
  );
}
