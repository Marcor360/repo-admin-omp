import type { DocumentData, DocumentReference } from 'firebase-admin/firestore';
import type Stripe from 'stripe';
import type { StripeIds } from '../../shared/contracts/stripeIds';

const ENDED_STATUSES: readonly Stripe.Subscription.Status[] = ['canceled', 'incomplete_expired'];

/**
 * OMP guarda estos identificadores en congregations/{id}/private/billing. El
 * documento raíz solo se consulta por las congregaciones que aún no pasaron
 * por la migración 2026-08-10-migrate-private-billing de OMP.
 */
export async function readStripeIds(
  congregationRef: DocumentReference,
  congregation: DocumentData,
): Promise<StripeIds> {
  const privateBilling = (await congregationRef.collection('private').doc('billing').get()).data();
  const legacyBilling = congregation.billing;
  return {
    customerId: privateBilling?.stripeCustomerId ?? legacyBilling?.stripeCustomerId ?? null,
    subscriptionId: privateBilling?.stripeSubscriptionId ?? legacyBilling?.stripeSubscriptionId ?? null,
  };
}

/**
 * OMP conserva el identificador después de cancelar, y Stripe rechaza cancelar
 * dos veces: por eso se consulta el estado antes.
 */
export async function cancelSubscriptionIfLive(stripe: Stripe, subscriptionId: string): Promise<void> {
  const { status } = await stripe.subscriptions.retrieve(subscriptionId);
  if (ENDED_STATUSES.includes(status)) return;
  await stripe.subscriptions.cancel(subscriptionId);
}
