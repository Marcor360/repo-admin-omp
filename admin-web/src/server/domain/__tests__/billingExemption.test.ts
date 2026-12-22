import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { buildBillingExemption } from '../billingExemption';

const grant = { reason: 'Promoción', expiresAt: null, grantedBy: 'owner@example.com' };

describe('buildBillingExemption', () => {
  it('concede la exención sin vencimiento con el formato que lee OMP', () => {
    expect(buildBillingExemption('free', grant)).toEqual({
      exempt: true,
      reason: 'Promoción',
      grantedBy: 'owner@example.com',
      grantedAt: FieldValue.serverTimestamp(),
      expiresAt: null,
    });
  });

  it('conserva el vencimiento como Timestamp', () => {
    const expiresAt = Timestamp.fromDate(new Date('2027-01-31T23:59:59.999Z'));

    expect(buildBillingExemption('free', { ...grant, expiresAt })).toMatchObject({ expiresAt });
  });

  it.each(['paid', 'manual', 'disabled'])('retira la exención en modo %s', (billingMode) => {
    expect(buildBillingExemption(billingMode, grant)).toEqual(FieldValue.delete());
  });
});
