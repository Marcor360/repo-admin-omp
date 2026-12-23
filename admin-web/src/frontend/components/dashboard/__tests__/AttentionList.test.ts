import { expect, it } from 'vitest';
import type { BillingMetrics, CongregationBillingRow, CongregationUsage, UsageMetrics } from '../../../../shared/contracts/metrics';
import { findAttentionItems } from '../AttentionList';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 23);

const usageOf = (rows: Partial<CongregationUsage>[]) =>
  ({ congregations: rows.map((row) => ({ isActive: true, lastActivityAt: NOW, ...row })) }) as UsageMetrics;
const billingOf = (rows: Partial<CongregationBillingRow>[]) =>
  ({ congregations: rows.map((row) => ({ situation: 'paying', activeUsers: 10, userLimit: 100, ...row })) }) as BillingMetrics;

it('señala pagos atrasados, planes al 90 % y congregaciones activas sin uso', () => {
  const items = findAttentionItems(
    usageOf([
      { id: 'reciente' },
      { id: 'quieta', lastActivityAt: NOW - 15 * DAY },
      { id: 'nueva', lastActivityAt: null },
      { id: 'inactiva', isActive: false, lastActivityAt: null },
    ]),
    billingOf([{ id: 'debe', situation: 'late' }, { id: 'llena', activeUsers: 90 }, { id: 'holgada', activeUsers: 89 }]),
    NOW,
  );
  expect(items.map(({ key }) => key)).toEqual(['late-debe', 'full-llena', 'idle-quieta', 'idle-nueva']);
});

it('funciona aunque falte una de las dos fuentes', () => {
  expect(findAttentionItems(null, null, NOW)).toEqual([]);
});
