import type { Firestore } from 'firebase-admin/firestore';

/** Usuarios activos de una congregación: los mismos que ocupan lugar en su plan. */
export async function countActiveUsers(database: Firestore, congregationId: string): Promise<number> {
  const active = database.collection('users').where('congregationId', '==', congregationId).where('isActive', '==', true);
  return (await active.count().get()).data().count;
}
