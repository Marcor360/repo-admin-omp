/** Respuesta de GET /api/congregations/:id/billing/stripe. */
export interface StripeIds {
  customerId: string | null;
  subscriptionId: string | null;
}
