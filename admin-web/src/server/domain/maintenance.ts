import { Timestamp, type DocumentReference, type Firestore } from 'firebase-admin/firestore';

/** Tope que también aplican el cliente y las reglas de OMP a `system/maintenance`. */
export const MAX_MAINTENANCE_HOURS = 5;
const MAX_MAINTENANCE_MS = MAX_MAINTENANCE_HOURS * 60 * 60 * 1000;

export interface ActiveMaintenance {
  startedAt: number;
  expiresAt: number;
}

/** Documento que consultan el cliente y las reglas de OMP para bloquear el acceso. */
export function maintenanceRef(db: Firestore): DocumentReference {
  return db.collection('system').doc('maintenance');
}

/**
 * Las fechas deben ser Timestamp: las reglas de OMP ignoran los números.
 * Cualquier usuario autenticado puede leer este documento, así que no debe
 * incluir quién activó el mantenimiento; eso queda en `adminAuditLogs`.
 */
export function buildMaintenance(now = Date.now()) {
  return {
    maintenanceMode: true,
    reason: 'system_maintenance',
    maintenanceStartedAt: Timestamp.fromMillis(now),
    maintenanceEndsAt: Timestamp.fromMillis(now + MAX_MAINTENANCE_MS),
  };
}

/** Devuelve el mantenimiento vigente, o null si no hay o ya venció. */
export function parseActiveMaintenance(
  data: FirebaseFirestore.DocumentData | undefined,
  now = Date.now(),
): ActiveMaintenance | null {
  if (data?.maintenanceMode !== true) return null;
  const { maintenanceStartedAt: startedAt, maintenanceEndsAt: endsAt } = data;
  if (!(startedAt instanceof Timestamp) || !(endsAt instanceof Timestamp)) return null;
  if (endsAt.toMillis() <= now) return null;
  return { startedAt: startedAt.toMillis(), expiresAt: endsAt.toMillis() };
}

export async function getActiveMaintenance(db: Firestore): Promise<ActiveMaintenance | null> {
  return parseActiveMaintenance((await maintenanceRef(db).get()).data());
}
