import type { Auth } from 'firebase-admin/auth';
import { FieldValue, type DocumentData, type Firestore } from 'firebase-admin/firestore';
import type { NewUser } from '../schemas/user.schemas';
import { generateTemporaryPassword } from '../utils/temporaryPassword';
import { reserveActiveSeat } from './activeUserCapacity';
import { newLeaderFields, type LeadershipPosition } from './leadership';
import { UserUpdateConflict } from './userActivation';

type CreationAuth = Pick<Auth, 'getUserByEmail' | 'createUser' | 'deleteUser'>;

const MAX_SUFFIX = 500;

const emailPart = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Correos posibles en el mismo orden que OMP (functions/src/users/email.ts). */
export function* emailCandidates(user: Pick<NewUser, 'firstName' | 'lastName'> & { middleName?: string }, domain: string): Generator<string> {
  const base = emailPart(user.firstName + user.lastName) || 'usuario';
  yield `${base}@${domain}`;
  if (user.middleName) yield `${emailPart(user.firstName + user.middleName + user.lastName)}@${domain}`;
  for (let suffix = 2; suffix < MAX_SUFFIX; suffix += 1) yield `${base}${suffix}@${domain}`;
}

async function isEmailTaken(auth: CreationAuth, database: Firestore, email: string): Promise<boolean> {
  try {
    await auth.getUserByEmail(email);
    return true;
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
  }
  return !(await database.collection('users').where('email', '==', email).limit(1).get()).empty;
}

async function findFreeEmail(auth: CreationAuth, database: Firestore, user: NewUser, domain: string): Promise<string> {
  for (const email of emailCandidates(user, domain)) {
    if (!(await isEmailTaken(auth, database, email))) return email;
  }
  throw new UserUpdateConflict('No se encontró un correo disponible para este nombre.');
}

/**
 * Crea la cuenta de acceso y el perfil, equivalente a `createUserByAdmin` en
 * OMP. Si el perfil no se puede guardar (por ejemplo, plan lleno), retira la cuenta.
 */
export async function createCongregationUser(input: {
  auth: CreationAuth;
  database: Firestore;
  congregationId: string;
  congregation: DocumentData;
  user: NewUser;
  position?: LeadershipPosition;
  actor: string;
}): Promise<{ uid: string; email: string; password: string }> {
  const { auth, database, congregationId, user, position, actor } = input;
  const domain: unknown = input.congregation.emailDomain ?? input.congregation.domain;
  if (typeof domain !== 'string' || !domain) {
    throw new UserUpdateConflict('La congregación no tiene un dominio de correo configurado.');
  }

  const email = await findFreeEmail(auth, database, user, domain.toLowerCase());
  const password = generateTemporaryPassword();
  const displayName = [user.firstName, user.middleName, user.lastName, user.secondLastName].filter(Boolean).join(' ');
  const { uid } = await auth.createUser({ email, password, displayName });

  try {
    await database.runTransaction(async (transaction) => {
      await reserveActiveSeat(database, transaction, congregationId);
      transaction.create(database.collection('users').doc(uid), {
        ...user,
        uid,
        email,
        emailKey: email,
        displayName,
        isActive: true,
        status: 'active',
        congregationId,
        congregationDomain: domain,
        serviceAssignments: [],
        serviceAssignmentKeys: [],
        isElder: false,
        isMinisterialServant: false,
        ...(position ? newLeaderFields(position) : {}),
        passwordIsTemporary: true,
        createdBy: actor,
        updatedBy: actor,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    await auth.deleteUser(uid).catch((rollbackError) => {
      console.error('CRITICAL: quedó una cuenta de acceso sin perfil:', { uid, rollbackError });
    });
    throw error;
  }
  return { uid, email, password };
}
