import { expect, it } from 'vitest';
import { buildUsageMetrics } from '../usage';

const NOW = Date.parse('2026-12-23T02:00:00Z');
const HOUR = 60 * 60 * 1000;

it('cuenta personas activas por periodo y la última sesión, sin congregaciones eliminadas', () => {
  const { congregations } = buildUsageMetrics({
    now: NOW,
    congregations: [{ id: 'norte', name: 'Norte', isActive: true }, { id: 'sur', name: 'Sur', isActive: false }],
    accounts: [
      { congregationId: 'norte', lastActivityAt: NOW - HOUR },
      { congregationId: 'norte', lastActivityAt: NOW - 3 * 24 * HOUR },
      { congregationId: 'norte', lastActivityAt: NOW - 60 * 24 * HOUR },
      { congregationId: 'eliminada', lastActivityAt: NOW },
    ],
  });

  expect(congregations).toEqual([
    { id: 'norte', name: 'Norte', isActive: true, lastActivityAt: NOW - HOUR, active24h: 1, active7d: 2, active30d: 2 },
    { id: 'sur', name: 'Sur', isActive: false, lastActivityAt: null, active24h: 0, active7d: 0, active30d: 0 },
  ]);
});
