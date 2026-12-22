/**
 * Modos de facturación del panel. OMP solo cobra por Stripe o exenta
 * (`billingExemption`), así que un pago acordado fuera de Stripe es `free`.
 */
export const BILLING_MODES = ['paid', 'free', 'disabled'] as const;

export type BillingMode = (typeof BILLING_MODES)[number];

export function isBillingMode(value: unknown): value is BillingMode {
  return BILLING_MODES.some((mode) => mode === value);
}

/** Lee el modo guardado; el antiguo `manual` equivale a una exención. */
export function resolveBillingMode(value: unknown): BillingMode {
  if (value === 'manual') return 'free';
  return isBillingMode(value) ? value : 'disabled';
}
