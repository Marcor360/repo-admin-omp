import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../../firebaseAdmin';
import usersRouter from '../users.routes';

vi.mock('../../firebaseAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../firebaseAdmin')>()),
  adminAuth: {
    getUser: async () => ({ disabled: false }),
    updateUser: async () => undefined,
    revokeRefreshTokens: async () => undefined,
  },
}));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const PROFILE = { firstName: 'Ana', lastName: 'Ruiz', role: 'user' };

// Requiere el emulador de Firestore: npm run test:emulator
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('cupo de usuarios activos', () => {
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

  async function seed(billing: Record<string, unknown>, active: number, inactive: number) {
    const congregation = firestore.collection('congregations').doc();
    const batch = firestore.batch();
    batch.set(congregation, { billing });
    const addUsers = (count: number, isActive: boolean) =>
      Array.from({ length: count }, () => {
        const ref = firestore.collection('users').doc();
        batch.set(ref, { ...PROFILE, congregationId: congregation.id, isActive });
        return ref.id;
      });
    const activeIds = addUsers(active, true);
    const inactiveIds = addUsers(inactive, false);
    await batch.commit();
    return { congregationId: congregation.id, activeIds, inactiveIds };
  }

  const save = (congregationId: string, userId: string, isActive: boolean) =>
    fetch(`${baseUrl}/congregations/${congregationId}/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...PROFILE, isActive }),
    });

  async function countActive(congregationId: string) {
    const snapshot = await firestore.collection('users')
      .where('congregationId', '==', congregationId).where('isActive', '==', true).count().get();
    return snapshot.data().count;
  }

  it('rechaza la activación con el plan lleno y no modifica al usuario', async () => {
    const { congregationId, inactiveIds } = await seed({ planKey: 'omp_80' }, 100, 1);

    const response = await save(congregationId, inactiveIds[0], true);

    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain('su plan permite 100');
    expect(await countActive(congregationId)).toBe(100);
  });

  it('admite solo una de dos activaciones simultáneas con un lugar libre', async () => {
    const { congregationId, inactiveIds } = await seed({ planKey: 'omp_80' }, 99, 2);

    const responses = await Promise.all(inactiveIds.map((id) => save(congregationId, id, true)));

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await countActive(congregationId)).toBe(100);
  }, 30_000); // La transacción que pierde espera el candado y reintenta.

  it('aplica el límite vigente cuando la congregación guarda el anterior', async () => {
    const { congregationId, inactiveIds } = await seed({ planKey: 'omp_80', activeUsersLimit: 80 }, 80, 1);

    expect((await save(congregationId, inactiveIds[0], true)).status).toBe(200);
  });

  it('permite editar y desactivar a un usuario activo con el plan lleno', async () => {
    const { congregationId, activeIds } = await seed({ planKey: 'omp_80' }, 100, 0);

    expect((await save(congregationId, activeIds[0], true)).status).toBe(200);
    expect((await save(congregationId, activeIds[0], false)).status).toBe(200);
    expect(await countActive(congregationId)).toBe(99);
  });
});
