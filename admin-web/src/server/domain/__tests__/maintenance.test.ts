import { Timestamp } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import { buildMaintenance, parseActiveMaintenance } from '../maintenance';

const NOW = Date.UTC(2026, 0, 1);
const FIVE_HOURS = 5 * 60 * 60 * 1000;

it('escribe solo los campos que OMP reconoce, con fechas Timestamp', () => {
  expect(buildMaintenance(NOW)).toEqual({
    maintenanceMode: true,
    reason: 'system_maintenance',
    maintenanceStartedAt: Timestamp.fromMillis(NOW),
    maintenanceEndsAt: Timestamp.fromMillis(NOW + FIVE_HOURS),
  });
});

it('está vigente hasta cumplir cinco horas', () => {
  const data = buildMaintenance(NOW);
  const active = { startedAt: NOW, expiresAt: NOW + FIVE_HOURS };
  expect(parseActiveMaintenance(data, NOW + FIVE_HOURS - 1)).toEqual(active);
  expect(parseActiveMaintenance(data, NOW + FIVE_HOURS)).toBeNull();
});

it('no hay mantenimiento sin documento', () => {
  expect(parseActiveMaintenance(undefined, NOW)).toBeNull();
});
