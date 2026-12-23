import { Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { PLAN_PRICES_MXN, PLAN_USER_LIMITS } from '../../shared/contracts/billing';
import { resolveBillingMode } from '../../shared/contracts/billingMode';
import type { BillingSituation, CongregationBillingRow } from '../../shared/contracts/metrics';
import { resolvePlanKey } from '../utils/planLegacy';

const PAYING_STATUSES = ['active', 'trialing'];
const LATE_STATUSES = ['past_due', 'unpaid', 'payment_action_required', 'incomplete'];

const toMillis = (value: unknown): number | null => (value instanceof Timestamp ? value.toMillis() : null);

/** Misma regla que `isBillingExempt` en OMP: sin fecha, la exención no vence. */
export function isExempt(data: DocumentData, now: number): boolean {
  if (data.billingExemption?.exempt !== true) return false;
  const expiresAt = toMillis(data.billingExemption.expiresAt);
  return expiresAt === null || expiresAt > now;
}

export function resolveSituation(data: DocumentData, now: number): BillingSituation {
  if (isExempt(data, now)) return 'exempt';
  const status: unknown = data.billing?.status;
  if (typeof status === 'string') {
    if (PAYING_STATUSES.includes(status)) return 'paying';
    if (LATE_STATUSES.includes(status)) return 'late';
  }
  return resolveBillingMode(data.billing?.billingMode) === 'paid' ? 'pending' : 'disabled';
}

export function toBillingRow(id: string, data: DocumentData, activeUsers: number, now: number): CongregationBillingRow {
  const planKey = resolvePlanKey(data);
  return {
    id,
    name: data.name ?? id,
    planKey,
    billingMode: resolveBillingMode(data.billing?.billingMode),
    situation: resolveSituation(data, now),
    priceMxn: PLAN_PRICES_MXN[planKey],
    activeUsers,
    userLimit: PLAN_USER_LIMITS[planKey],
    nextPaymentAt: toMillis(data.billing?.nextPaymentDate) ?? toMillis(data.billing?.currentPeriodEnd),
    exemptUntil: toMillis(data.billingExemption?.expiresAt),
  };
}

/** Suma mensual de los planes que están en una situación de cobro dada. */
export function monthlyTotal(rows: CongregationBillingRow[], situation: BillingSituation): number {
  return rows.filter((row) => row.situation === situation).reduce((total, row) => total + row.priceMxn, 0);
}
