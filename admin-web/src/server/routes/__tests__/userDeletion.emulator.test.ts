import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../firebaseAdmin';
import usersRouter from '../users.routes';

const { deleteAuthUser } = vi.hoisted(() => ({ deleteAuthUser: vi.fn(async () => undefined) }));
vi.mock('../../firebaseAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../firebaseAdmin')>()),
  adminAuth: { deleteUser: deleteAuthUser },
}));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const PAST = '2020-01-01';
const FUTURE = '2999-01-01';

// Requiere el emulador de Firestore.
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('DELETE /:userId', () => {
  const firestore = db!;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express().use(express.json()).use('/congregations/:id/users', usersRouter);
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  beforeEach(() => { deleteAuthUser.mockClear(); });

  async function seedUser(flags: Record<string, unknown> = {}) {
    const congregation = firestore.collection('congregations').doc();
    const user = firestore.collection('users').doc();
    await user.set({ congregationId: congregation.id, isActive: true, ...flags });
    const remove = () =>
      fetch(`${baseUrl}/congregations/${congregation.id}/users/${user.id}`, { method: 'DELETE' });
    return { congregation, user, remove };
  }

  async function expectBlocked({ user, remove }: Awaited<ReturnType<typeof seedUser>>, message: string) {
    const response = await remove();
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain(message);
    expect(deleteAuthUser).not.toHaveBeenCalled();
    expect((await user.get()).exists).toBe(true);
  }

  it.each(['protectedFromDeletion', 'isSystemUser', 'isPrimaryAdmin', 'isRootAdmin', 'systemProtected'])(
    'rechaza a un usuario con %s',
    async (flag) => { await expectBlocked(await seedUser({ [flag]: true }), 'protegido'); },
  );

  it.each([
    ['meetings', 'reuniones', (uid: string) => ({ assignedUserIds: [uid], meetingDate: FUTURE })],
    ['assignments', 'asignaciones', (uid: string) => ({ assignedToUid: uid, date: FUTURE })],
    ['cleaningGroups', 'grupos de limpieza', (uid: string) => ({ memberIds: [uid] })],
    ['outgoingTalks', 'discursos', (uid: string) => ({ speakerUserId: uid, status: 'scheduled' })],
    ['hospitalitySchedules', 'hospitalidad', (uid: string) => ({ items: [{ userId: uid, meetingDate: FUTURE }] })],
  ])('rechaza a un usuario con referencias activas en %s', async (collection, label, build) => {
    const seeded = await seedUser();
    await seeded.congregation.collection(collection).add(build(seeded.user.id));
    await expectBlocked(seeded, label);
  });

  it('elimina a un usuario que solo tiene historial', async () => {
    const { congregation, user, remove } = await seedUser();
    await Promise.all([
      congregation.collection('meetings').add({ assignedUserIds: [user.id], meetingDate: PAST }),
      congregation.collection('assignments').add({ assignedToUid: user.id, date: FUTURE, status: 'cancelled' }),
      congregation.collection('cleaningGroups').add({ memberIds: [user.id], isActive: false }),
      congregation.collection('outgoingTalks').add({ speakerUserId: user.id, status: 'completed' }),
      congregation.collection('hospitalitySchedules').add({ items: [{ userId: user.id, meetingDate: PAST }] }),
    ]);

    expect((await remove()).status).toBe(200);
    expect(deleteAuthUser).toHaveBeenCalledExactlyOnceWith(user.id);
    expect((await user.get()).exists).toBe(false);
  });
});
