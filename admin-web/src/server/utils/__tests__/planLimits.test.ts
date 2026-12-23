import { describe, expect, it } from 'vitest';
import { currentPlanLimit, retiredLimitUpdates } from '../planLimits';

describe('currentPlanLimit', () => {
  it.each([
    [70, 100], [80, 100], [120, 170], [150, 170], [200, 270], [250, 270],
  ])('actualiza el cupo retirado %i a %i', (stored, expected) => {
    expect(currentPlanLimit(stored)).toBe(expected);
  });

  it.each([100, 170, 270, 300])('conserva el cupo vigente o personalizado %i', (stored) => {
    expect(currentPlanLimit(stored)).toBe(stored);
  });
});

describe('retiredLimitUpdates', () => {
  const updatesFor = (data: Record<string, unknown>) =>
    retiredLimitUpdates((field) => data[field], Object.keys(data));

  it('devuelve solo los campos con un cupo retirado', () => {
    expect(updatesFor({ 'billing.activeUsersLimit': 150, 'billing.userLimit': 170, userLimit: 80 }))
      .toEqual({ 'billing.activeUsersLimit': 170, userLimit: 100 });
  });

  it('no toca cupos ausentes, nulos, personalizados o no numéricos', () => {
    expect(updatesFor({ a: undefined, b: null, c: 300, d: '80' })).toEqual({});
  });
});
