import { Timestamp } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { monthlyTotal, resolveSituation, toBillingRow } from '../billingSummary';

const NOW = Date.parse('2026-12-23T00:00:00Z');
const at = (iso: string) => Timestamp.fromMillis(Date.parse(iso));

describe('resolveSituation', () => {
  it.each([
    ['al corriente', { billing: { status: 'active' } }, 'paying'],
    ['con pago atrasado', { billing: { status: 'past_due', billingMode: 'paid' } }, 'late'],
    ['con cobro pero sin suscripción', { billing: { status: 'none', billingMode: 'paid' } }, 'pending'],
    ['sin cobro', { billing: { status: 'none', billingMode: 'disabled' } }, 'disabled'],
    ['exenta sin fecha', { billing: { status: 'active' }, billingExemption: { exempt: true, expiresAt: null } }, 'exempt'],
    ['exención vencida', { billing: { status: 'past_due' }, billingExemption: { exempt: true, expiresAt: at('2026-12-01') } }, 'late'],
    ['sin datos de cobro', {}, 'disabled'],
  ])('%s', (_name, data, expected) => {
    expect(resolveSituation(data, NOW)).toBe(expected);
  });
});

describe('monthlyTotal', () => {
  it('suma el precio de los planes en esa situación', () => {
    const rows = [
      toBillingRow('a', { billing: { status: 'active', planKey: 'omp_80' } }, 10, NOW),
      toBillingRow('b', { billing: { status: 'active', planKey: 'omp_250' } }, 10, NOW),
      toBillingRow('c', { billing: { status: 'past_due', planKey: 'omp_150' } }, 10, NOW),
    ];
    expect(monthlyTotal(rows, 'paying')).toBe(270);
    expect(monthlyTotal(rows, 'late')).toBe(120);
  });
});
