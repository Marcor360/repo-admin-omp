import type { BillingPlanKey } from './billing';
import type { BillingMode } from './billingMode';

/** Días que se pueden consultar en las gráficas de uso. */
export const USAGE_RANGES = [7, 30, 90] as const;
export type UsageRange = (typeof USAGE_RANGES)[number];

export interface CongregationUsage {
  id: string;
  name: string;
  isActive: boolean;
  /** Epoch en ms de la última sesión de cualquiera de sus cuentas; `null` si nunca hubo. */
  lastActivityAt: number | null;
  active24h: number;
  active7d: number;
  active30d: number;
  /** Suma de personas activas por hora dentro del rango. */
  personHours: number;
}

export interface UsageMetrics {
  days: UsageRange;
  timeZone: string;
  /** Primer día con mediciones por hora dentro del rango; `null` si OMP aún no registra. */
  measuredSince: string | null;
  congregations: CongregationUsage[];
  /** 24 valores: personas-hora por hora del día. */
  byHour: number[];
  byDay: { date: string; personHours: number }[];
}

export type BillingSituation = 'paying' | 'late' | 'pending' | 'exempt' | 'disabled';

export interface CongregationBillingRow {
  id: string;
  name: string;
  planKey: BillingPlanKey;
  billingMode: BillingMode;
  situation: BillingSituation;
  priceMxn: number;
  activeUsers: number;
  userLimit: number;
  nextPaymentAt: number | null;
  exemptUntil: number | null;
}

export interface PaymentEvent {
  id: string;
  congregationId: string;
  congregationName: string;
  status: string;
  amount: number | null;
  currency: string;
  invoiceUrl: string | null;
  createdAt: number;
}

export interface BillingMetrics {
  monthlyRevenueMxn: number;
  lateRevenueMxn: number;
  collectedMxn: number;
  paymentsDays: number;
  congregations: CongregationBillingRow[];
  payments: PaymentEvent[];
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  targetName: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: number;
}
