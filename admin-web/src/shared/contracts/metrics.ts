import type { BillingPlanKey } from './billing';
import type { BillingMode } from './billingMode';

export interface CongregationUsage {
  id: string;
  name: string;
  isActive: boolean;
  /** Epoch en ms de la última sesión de cualquiera de sus cuentas; `null` si nunca hubo. */
  lastActivityAt: number | null;
  /** Personas cuya última sesión cae dentro de cada periodo. */
  active24h: number;
  active7d: number;
  active30d: number;
}

export interface UsageMetrics {
  congregations: CongregationUsage[];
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
