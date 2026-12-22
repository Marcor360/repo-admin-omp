import { PLAN_USER_LIMITS } from '../../shared/contracts/billing';

/**
 * Cupos de versiones anteriores de los planes que pueden seguir guardados en
 * Firestore. Equivale a `normalizePlanLimit` de OMP
 * (functions/src/shared/plan-limits.ts), que los convierte al leerlos.
 */
const RETIRED_PLAN_LIMITS: ReadonlyMap<number, number> = new Map([
  [70, PLAN_USER_LIMITS.omp_80],
  [80, PLAN_USER_LIMITS.omp_80],
  [120, PLAN_USER_LIMITS.omp_150],
  [150, PLAN_USER_LIMITS.omp_150],
  [200, PLAN_USER_LIMITS.omp_250],
  [250, PLAN_USER_LIMITS.omp_250],
]);

/** Cupo vigente de un valor guardado; los personalizados se conservan. */
export function currentPlanLimit(stored: number): number {
  return RETIRED_PLAN_LIMITS.get(stored) ?? stored;
}

/** Actualización de Firestore para los campos que aún guardan un cupo retirado. */
export function retiredLimitUpdates(
  read: (field: string) => unknown,
  fields: readonly string[]
): Record<string, number> {
  const updates: Record<string, number> = {};
  for (const field of fields) {
    const stored = read(field);
    if (typeof stored === 'number' && currentPlanLimit(stored) !== stored) {
      updates[field] = currentPlanLimit(stored);
    }
  }
  return updates;
}
