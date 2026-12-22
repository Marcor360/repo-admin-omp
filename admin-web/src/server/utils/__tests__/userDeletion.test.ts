import type { DocumentReference } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { deleteProfileForGood } from '../userDeletion';

function recordingRef() {
  const calls: unknown[] = [];
  const ref = {
    update: async (data: unknown) => { calls.push(data); },
    delete: async () => { calls.push('delete'); },
  } as unknown as DocumentReference;
  return { ref, calls };
}

describe('deleteProfileForGood', () => {
  it('retira la protección antes de borrar para que OMP no restaure el perfil', async () => {
    const { ref, calls } = recordingRef();
    await deleteProfileForGood(ref, { isSystemUser: true });
    expect(calls).toEqual([
      {
        protectedFromDeletion: false,
        isSystemUser: false,
        isPrimaryAdmin: false,
        isRootAdmin: false,
        systemProtected: false,
      },
      'delete',
    ]);
  });

  it('borra directamente los perfiles sin protección', async () => {
    const { ref, calls } = recordingRef();
    await deleteProfileForGood(ref, { isSystemUser: false });
    expect(calls).toEqual(['delete']);
  });
});
