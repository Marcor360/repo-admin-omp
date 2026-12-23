import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { auth, transaction, userRef } = vi.hoisted(() => ({
  auth: { getUser: vi.fn(), updateUser: vi.fn(), revokeRefreshTokens: vi.fn() },
  transaction: { get: vi.fn(), set: vi.fn(), update: vi.fn() },
  userRef: { get: vi.fn() },
}));

vi.mock('../../firebaseAdmin', () => ({
  db: {
    collection: (name: string) => (name === 'users'
      ? { doc: () => userRef, where: () => ({ where: () => ({ count: () => 'activeCount' }) }) }
      : { doc: () => ({ collection: () => ({ doc: () => 'privateDoc' }) }) }),
    runTransaction: (run: (tx: typeof transaction) => unknown) => run(transaction),
  },
  adminAuth: auth,
}));
vi.mock('../../utils/auditLog', () => ({ writeAuditLog: async () => undefined }));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import usersRoutes from '../users.routes';

let server: Server;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/congregations/:id/users', usersRoutes);
  await new Promise<void>(resolve => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
});

afterAll(() => new Promise(resolve => server.close(resolve)));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  auth.updateUser.mockResolvedValue(undefined);
  auth.revokeRefreshTokens.mockResolvedValue(undefined);
  mockProfile({ activeUsers: 1 });
});

function mockProfile({ activeUsers }: { activeUsers: number }) {
  const profile = { congregationId: 'c1', isActive: false };
  userRef.get.mockResolvedValue({ exists: true, id: 'u1', data: () => profile });
  transaction.get.mockImplementation(async (target: unknown) => {
    if (target === 'activeCount') return { data: () => ({ count: activeUsers }) };
    const data = target === userRef ? profile : undefined;
    return { data: () => data, get: (field: string) => data?.[field as keyof typeof profile] };
  });
}

function saveUser(isActive: boolean) {
  const { port } = server.address() as AddressInfo;
  return fetch(`http://127.0.0.1:${port}/congregations/c1/users/u1`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Ana', lastName: 'Ruiz', role: 'user', isActive }),
  });
}

describe('PATCH usuario: activación', () => {
  it('reactivar habilita la cuenta y escribe isActive y status', async () => {
    auth.getUser.mockResolvedValue({ disabled: true });

    expect((await saveUser(true)).status).toBe(200);
    expect(auth.updateUser).toHaveBeenCalledWith('u1', { disabled: false });
    expect(transaction.update).toHaveBeenCalledWith(userRef, expect.objectContaining({ isActive: true, status: 'active' }));
    expect(auth.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it('desactivar deshabilita la cuenta y cierra las sesiones', async () => {
    auth.getUser.mockResolvedValue({ disabled: false });

    expect((await saveUser(false)).status).toBe(200);
    expect(auth.updateUser).toHaveBeenCalledWith('u1', { disabled: true });
    expect(transaction.update).toHaveBeenCalledWith(userRef, expect.objectContaining({ isActive: false, status: 'inactive' }));
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith('u1');
  });

  it('no toca la cuenta si ya está en el estado pedido', async () => {
    auth.getUser.mockResolvedValue({ disabled: false });

    expect((await saveUser(true)).status).toBe(200);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('restaura la cuenta si falla Firestore', async () => {
    auth.getUser.mockResolvedValue({ disabled: false });
    transaction.update.mockImplementation(() => { throw new Error('firestore'); });

    expect((await saveUser(false)).status).toBe(500);
    expect(auth.updateUser).toHaveBeenLastCalledWith('u1', { disabled: false });
    expect(auth.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it('vuelve a deshabilitar la cuenta si no hay cupo', async () => {
    auth.getUser.mockResolvedValue({ disabled: true });
    mockProfile({ activeUsers: 1000 });

    expect((await saveUser(true)).status).toBe(409);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(auth.updateUser).toHaveBeenLastCalledWith('u1', { disabled: true });
  });

  it('mantiene la desactivación si falla el cierre de sesiones', async () => {
    auth.getUser.mockResolvedValue({ disabled: false });
    auth.revokeRefreshTokens.mockRejectedValue(new Error('revoke'));

    expect((await saveUser(false)).status).toBe(200);
    expect(auth.updateUser).toHaveBeenCalledTimes(1);
  });

  it('responde 409 sin escribir si no existe la cuenta de acceso', async () => {
    auth.getUser.mockRejectedValue(Object.assign(new Error('missing'), { code: 'auth/user-not-found' }));

    expect((await saveUser(true)).status).toBe(409);
    expect(transaction.update).not.toHaveBeenCalled();
  });
});
