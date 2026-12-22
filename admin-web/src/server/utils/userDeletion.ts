import type { DocumentData, DocumentReference } from 'firebase-admin/firestore';
import { isProtectedUser, PROTECTION_FLAGS } from '../../shared/contracts/userProtection';

const CLOSED_STATUSES = ['completed', 'cancelled', 'archived'];

/**
 * Tipos de referencias que impiden borrar a un usuario. Replica el criterio de
 * preflightUserDeletion en OMP (functions/src/users/user-deletion.ts).
 */
export async function findActiveReferences(
  congregation: DocumentReference,
  userId: string,
): Promise<string[]> {
  const today = new Date().toISOString().slice(0, 10);
  const isPending = ({ status, meetingDate, date }: DocumentData) => {
    if (CLOSED_STATUSES.includes(status)) return false;
    const day = [meetingDate, date].find((value) => typeof value === 'string');
    return !day || day >= today;
  };

  const [meetings, assignments, cleaningGroups, talks, hospitality] = await Promise.all([
    congregation.collection('meetings').where('assignedUserIds', 'array-contains', userId).get(),
    congregation.collection('assignments').where('assignedToUid', '==', userId).get(),
    congregation.collection('cleaningGroups').where('memberIds', 'array-contains', userId).get(),
    congregation.collection('outgoingTalks').where('speakerUserId', '==', userId).get(),
    congregation.collection('hospitalitySchedules').get(),
  ]);
  const hospitalityItems: DocumentData[] = hospitality.docs.flatMap((doc) => {
    const { items } = doc.data();
    return Array.isArray(items) ? items : [];
  });

  const activeByKind: Record<string, boolean> = {
    reuniones: meetings.docs.some((doc) => isPending(doc.data())),
    asignaciones: assignments.docs.some((doc) => isPending(doc.data())),
    'grupos de limpieza': cleaningGroups.docs.some((doc) => doc.data().isActive !== false),
    discursos: talks.docs.some((doc) => doc.data().status === 'scheduled'),
    hospitalidad: hospitalityItems.some((item) =>
      item?.userId === userId && (typeof item.meetingDate !== 'string' || item.meetingDate >= today)),
  };
  return Object.keys(activeByKind).filter((kind) => activeByKind[kind]);
}

/**
 * Borra un perfil al eliminar su congregación. Las marcas se retiran en una
 * escritura previa porque el disparador deleteAuthUserOnProfileDelete de OMP
 * restaura los perfiles que se borran con ellas.
 */
export async function deleteProfileForGood(ref: DocumentReference, profile: DocumentData): Promise<void> {
  if (isProtectedUser(profile)) {
    await ref.update(Object.fromEntries(PROTECTION_FLAGS.map((flag) => [flag, false])));
  }
  await ref.delete();
}
