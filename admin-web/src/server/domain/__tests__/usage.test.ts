import { describe, expect, it } from 'vitest';
import { buildUsageMetrics, usageDates } from '../usage';

const NOW = Date.parse('2026-12-23T02:00:00Z'); // 22 dic, 20:00 en México
const HOUR = 60 * 60 * 1000;

describe('usageDates', () => {
  it('termina hoy según el horario de México', () => {
    expect(usageDates(3, NOW)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
  });
});

describe('buildUsageMetrics', () => {
  const metrics = buildUsageMetrics({
    days: 7,
    now: NOW,
    congregations: [{ id: 'norte', name: 'Norte', isActive: true }, { id: 'sur', name: 'Sur', isActive: false }],
    accounts: [
      { congregationId: 'norte', lastActivityAt: NOW - HOUR },
      { congregationId: 'norte', lastActivityAt: NOW - 3 * 24 * HOUR },
      { congregationId: 'norte', lastActivityAt: NOW - 60 * 24 * HOUR },
      { congregationId: 'eliminada', lastActivityAt: NOW },
    ],
    usageDays: [
      { date: '2026-12-21', hours: { '09': { norte: 2, eliminada: 9 }, '19': {} } },
      { date: '2026-12-22', hours: { '19': { norte: 3, sur: 1 } } },
    ],
  });

  it('cuenta personas activas por ventana y la última sesión', () => {
    expect(metrics.congregations[0]).toMatchObject({
      lastActivityAt: NOW - HOUR, active24h: 1, active7d: 2, active30d: 2, personHours: 5,
    });
    expect(metrics.congregations[1]).toMatchObject({ lastActivityAt: null, active30d: 0, personHours: 1 });
  });

  it('suma por hora y por día sin las congregaciones eliminadas', () => {
    expect(metrics.byHour[9]).toBe(2);
    expect(metrics.byHour[19]).toBe(4);
    expect(metrics.byDay).toHaveLength(7);
    expect(metrics.byDay.at(-1)).toEqual({ date: '2026-12-22', personHours: 4 });
    expect(metrics.measuredSince).toBe('2026-12-21');
  });
});
