import type { Auth } from 'firebase-admin/auth';

type ActivationAuth = Pick<Auth, 'getUser' | 'updateUser' | 'revokeRefreshTokens'>;

/** La actualización no procede; el mensaje se muestra a quien usa el panel. */
export class UserUpdateConflict extends Error {}

/**
 * Mantiene Firebase Auth y Firestore en el mismo estado de activación, igual
 * que `updateUserByAdmin` en OMP. Si `applyFirestore` lanza, restaura la
 * cuenta y propaga el error; al desactivar, cierra las sesiones abiertas.
 */
export async function applyUserActivation(
  auth: ActivationAuth,
  uid: string,
  isActive: boolean,
  applyFirestore: () => Promise<unknown>,
): Promise<void> {
  const { disabled: wasDisabled } = await auth.getUser(uid).catch(error => {
    if (error?.code === 'auth/user-not-found') {
      throw new UserUpdateConflict('El usuario no tiene una cuenta de acceso en Firebase Auth.');
    }
    throw error;
  });
  const disabled = !isActive;
  const changed = wasDisabled !== disabled;

  if (changed) await auth.updateUser(uid, { disabled });

  try {
    await applyFirestore();
  } catch (error) {
    if (changed) {
      await auth.updateUser(uid, { disabled: wasDisabled }).catch(rollbackError => {
        console.error('CRITICAL: Auth y Firestore quedaron en estados distintos:', { uid, rollbackError });
      });
    }
    throw error;
  }

  if (changed && disabled) {
    // La cuenta ya quedó deshabilitada: un fallo aquí no revierte la operación.
    await auth.revokeRefreshTokens(uid).catch(revokeError => {
      console.error('Usuario desactivado sin cerrar sus sesiones:', { uid, revokeError });
    });
  }
}
