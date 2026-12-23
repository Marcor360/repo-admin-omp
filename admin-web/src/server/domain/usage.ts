import type { CongregationUsage, UsageMetrics } from '../../shared/contracts/metrics';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AccountActivity {
  congregationId: string;
  lastActivityAt: number;
}

interface CongregationSummary {
  id: string;
  name: string;
  isActive: boolean;
}

/** Uso de cada congregación según la última sesión de sus cuentas. */
export function buildUsageMetrics({ now, congregations, accounts }: {
  now: number;
  congregations: CongregationSummary[];
  accounts: AccountActivity[];
}): UsageMetrics {
  const usage = new Map<string, CongregationUsage>(congregations.map((congregation) => [
    congregation.id,
    { ...congregation, lastActivityAt: null, active24h: 0, active7d: 0, active30d: 0 },
  ]));

  for (const { congregationId, lastActivityAt } of accounts) {
    const row = usage.get(congregationId);
    if (!row) continue; // Congregación eliminada.
    const age = now - lastActivityAt;
    row.lastActivityAt = Math.max(row.lastActivityAt ?? 0, lastActivityAt);
    if (age <= DAY_MS) row.active24h += 1;
    if (age <= 7 * DAY_MS) row.active7d += 1;
    if (age <= 30 * DAY_MS) row.active30d += 1;
  }

  return { congregations: [...usage.values()] };
}
