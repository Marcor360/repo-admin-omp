import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { AccountActivity } from '../domain/usage';

const AUTH_PAGE_SIZE = 1000;
const PROFILE_BATCH_SIZE = 300;

/** uid → congregación. No cambia durante la vida de una cuenta, así que se lee una vez por proceso. */
const congregationByUid = new Map<string, string>();

async function loadCongregations(database: Firestore, uids: string[]): Promise<void> {
  const missing = uids.filter((uid) => !congregationByUid.has(uid));
  for (let index = 0; index < missing.length; index += PROFILE_BATCH_SIZE) {
    const refs = missing.slice(index, index + PROFILE_BATCH_SIZE).map((uid) => database.collection('users').doc(uid));
    for (const profile of await database.getAll(...refs, { fieldMask: ['congregationId'] })) {
      const congregationId: unknown = profile.get('congregationId');
      if (typeof congregationId === 'string') congregationByUid.set(profile.id, congregationId);
    }
  }
}

/** Última actividad de cada cuenta según Firebase Auth. Sale agregada por congregación, nunca por persona. */
export async function readAccountActivity(auth: Auth, database: Firestore): Promise<AccountActivity[]> {
  const lastActivity = new Map<string, number>();
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(AUTH_PAGE_SIZE, pageToken);
    for (const { uid, metadata } of page.users) {
      const time = Date.parse(metadata.lastRefreshTime || metadata.lastSignInTime || '');
      if (Number.isFinite(time)) lastActivity.set(uid, time);
    }
    pageToken = page.pageToken;
  } while (pageToken);

  await loadCongregations(database, [...lastActivity.keys()]);
  return [...lastActivity].flatMap(([uid, lastActivityAt]) => {
    const congregationId = congregationByUid.get(uid);
    return congregationId ? [{ congregationId, lastActivityAt }] : [];
  });
}
