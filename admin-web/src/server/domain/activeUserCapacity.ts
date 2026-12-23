import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { PLAN_USER_LIMITS } from '../../shared/contracts/billing';
import { normalizeLegacyPlanKey } from '../utils/planLegacy';
import { currentPlanLimit } from '../utils/planLimits';
import { UserUpdateConflict } from './userActivation';

/**
 * Reserva un lugar del plan dentro de la transacción, como `writeActiveProfile`
 * en OMP. Ambos escriben el mismo candado, así que dos altas simultáneas no
 * pueden superar el cupo. Hace lecturas: llamarla antes de cualquier escritura.
 */
export async function reserveActiveSeat(
  database: Firestore,
  transaction: Transaction,
  congregationId: string,
): Promise<void> {
  const congregation = database.collection('congregations').doc(congregationId);
  const lock = congregation.collection('private').doc('activeUserCapacity');
  await transaction.get(lock);
  const [root, legacy] = await Promise.all([
    transaction.get(congregation),
    transaction.get(congregation.collection('private').doc('plan')),
  ]);
  const billing = root.get('billing') ?? {};
  const key = normalizeLegacyPlanKey(billing.planKey ?? root.get('planKey') ?? legacy.get('planKey') ?? legacy.get('planId')) ?? 'omp_80';
  const stored = billing.activeUsersLimit ?? billing.userLimit ?? root.get('activeUsersLimit') ?? root.get('userLimit')
    ?? legacy.get('activeUsersLimit') ?? legacy.get('userLimit');
  const limit = typeof stored === 'number' && Number.isFinite(stored)
    ? Math.max(PLAN_USER_LIMITS.omp_80, currentPlanLimit(Math.floor(stored))) : PLAN_USER_LIMITS[key];

  const active = database.collection('users').where('congregationId', '==', congregationId).where('isActive', '==', true);
  const total = (await transaction.get(active.count())).data().count;
  if (total >= limit) {
    throw new UserUpdateConflict(`La congregación tiene ${total} usuarios activos y su plan permite ${limit}. No quedan lugares disponibles.`);
  }
  transaction.set(lock, { updatedAt: FieldValue.serverTimestamp() });
}
