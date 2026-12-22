import { FieldValue, type Timestamp } from 'firebase-admin/firestore';

interface BillingExemptionGrant {
  reason: string | null;
  expiresAt: Timestamp | null;
  grantedBy: string | null;
}

/**
 * Valor de congregations/{id}.billingExemption: el único campo que OMP (reglas,
 * Functions y cliente) consulta para no aplicar restricciones de cobro.
 * Solo el modo "Gratis / Exenta" concede la exención; los demás la retiran.
 */
export function buildBillingExemption(billingMode: string, grant: BillingExemptionGrant) {
  if (billingMode !== 'free') return FieldValue.delete();
  return { exempt: true, ...grant, grantedAt: FieldValue.serverTimestamp() };
}
