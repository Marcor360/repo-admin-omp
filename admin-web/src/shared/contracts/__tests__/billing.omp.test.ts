import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { currentPlanLimit } from '../../../server/utils/planLimits';
import { BILLING_PLANS, PLAN_LABELS, PLAN_PRICES_MXN, PLAN_USER_LIMITS } from '../billing';

const { OMP_PATH } = process.env;

/** Compara el contrato con el código real de OMP. Requiere OMP_PATH (ver README). */
describe.skipIf(!OMP_PATH)('billing contract contra el código de OMP', () => {
  let omp: Record<string, unknown>;
  let normalizePlanLimit: (value: unknown, plan: string) => number;

  beforeAll(async () => {
    const root = path.resolve(OMP_PATH!);
    omp = await import(/* @vite-ignore */ path.join(root, 'src/types/billing.ts'));
    ({ normalizePlanLimit } = await import(/* @vite-ignore */ path.join(root, 'functions/src/shared/plan-limits.ts')));
  });

  it('usa las mismas claves, etiquetas, límites y precios', () => {
    expect(BILLING_PLANS).toEqual(omp.BILLING_PLANS);
    expect(PLAN_LABELS).toEqual(omp.BILLING_PLAN_LABELS);
    expect(PLAN_USER_LIMITS).toEqual(omp.BILLING_PLAN_LIMITS);
    expect(PLAN_PRICES_MXN).toEqual(omp.BILLING_PLAN_PRICES_MXN);
  });

  it.each([70, 80, 100, 120, 150, 170, 200, 250, 270, 300])('interpreta igual el cupo guardado %i', (stored) => {
    expect(currentPlanLimit(stored)).toBe(normalizePlanLimit(stored, 'omp_80'));
  });
});
