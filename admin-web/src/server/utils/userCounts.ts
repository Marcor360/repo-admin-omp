import type { Firestore } from 'firebase-admin/firestore';

/** Usuarios activos de una congregación, sin contar la cuenta del sistema. */
export async function countActiveUsers(database: Firestore, congregationId: string): Promise<number> {
  const active = database.collection('users').where('congregationId', '==', congregationId).where('isActive', '==', true);
  const [total, system] = await Promise.all([
    active.count().get(),
    active.where('isSystemUser', '==', true).count().get(),
  ]);
  return total.data().count - system.data().count;
}
