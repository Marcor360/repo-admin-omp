import { describe, expect, it } from 'vitest';
import { isBillingMode, resolveBillingMode } from '../billingMode';

describe('billingMode', () => {
  it('rechaza el modo manual y los valores desconocidos', () => {
    expect(isBillingMode('manual')).toBe(false);
    expect(isBillingMode(undefined)).toBe(false);
  });

  it.each(['paid', 'free', 'disabled'] as const)('conserva el modo %s', (mode) => {
    expect(isBillingMode(mode)).toBe(true);
    expect(resolveBillingMode(mode)).toBe(mode);
  });

  it('lee el modo manual guardado como exención', () => {
    expect(resolveBillingMode('manual')).toBe('free');
  });

  it('usa disabled cuando no hay un modo válido', () => {
    expect(resolveBillingMode(undefined)).toBe('disabled');
    expect(resolveBillingMode('otro')).toBe('disabled');
  });
});
