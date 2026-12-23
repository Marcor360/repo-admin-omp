import type { CongregationUsage, UsageMetrics, UsageRange } from '../../shared/contracts/metrics';

/** Zona horaria con la que OMP guarda `usageDaily` (functions/src/usage-metrics.ts). */
export const USAGE_TIME_ZONE = 'America/Mexico_City';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AccountActivity {
  congregationId: string;
  lastActivityAt: number;
}

export interface UsageDay {
  date: string;
  hours: Record<string, Record<string, number>>;
}

interface CongregationSummary {
  id: string;
  name: string;
  isActive: boolean;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: USAGE_TIME_ZONE });

/** Fechas AAAA-MM-DD del rango, de la más antigua a hoy. */
export function usageDates(days: number, now: number): string[] {
  return Array.from({ length: days }, (_, index) => dayFormat.format(now - (days - 1 - index) * DAY_MS));
}

export function buildUsageMetrics(input: {
  days: UsageRange;
  now: number;
  congregations: CongregationSummary[];
  accounts: AccountActivity[];
  usageDays: UsageDay[];
}): UsageMetrics {
  const { days, now, accounts, usageDays } = input;
  const usage = new Map<string, CongregationUsage>(input.congregations.map((congregation) => [
    congregation.id,
    { ...congregation, lastActivityAt: null, active24h: 0, active7d: 0, active30d: 0, personHours: 0 },
  ]));

  for (const { congregationId, lastActivityAt } of accounts) {
    const row = usage.get(congregationId);
    if (!row) continue;
    const age = now - lastActivityAt;
    row.lastActivityAt = Math.max(row.lastActivityAt ?? 0, lastActivityAt);
    if (age <= DAY_MS) row.active24h += 1;
    if (age <= 7 * DAY_MS) row.active7d += 1;
    if (age <= 30 * DAY_MS) row.active30d += 1;
  }

  const byHour = new Array<number>(24).fill(0);
  const totalsByDate = new Map<string, number>();
  for (const { date, hours } of usageDays) {
    let dayTotal = 0;
    for (const [hour, counts] of Object.entries(hours)) {
      for (const [congregationId, count] of Object.entries(counts)) {
        const row = usage.get(congregationId);
        if (!row) continue; // Congregación eliminada.
        row.personHours += count;
        byHour[Number(hour)] += count;
        dayTotal += count;
      }
    }
    totalsByDate.set(date, dayTotal);
  }

  return {
    days,
    timeZone: USAGE_TIME_ZONE,
    measuredSince: [...totalsByDate.keys()].sort()[0] ?? null,
    congregations: [...usage.values()],
    byHour,
    byDay: usageDates(days, now).map((date) => ({ date, personHours: totalsByDate.get(date) ?? 0 })),
  };
}
