import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { add, update } = vi.hoisted(() => ({ add: vi.fn(), update: vi.fn() }));

vi.mock('../../utils/auditLog', () => ({ writeAuditLog: async () => undefined }));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../../firebaseAdmin', () => {
  const ref = {
    update,
    get: async () => ({ id: 'aviso-1', exists: true, data: () => ({}) }),
  };
  return { db: { collection: () => ({ add: add.mockResolvedValue(ref), doc: () => ref }) } };
});

import announcementsRoutes from '../announcements.routes';

const baseBody = {
  title: 'Mantenimiento',
  message: 'Habrá una pausa breve.',
  type: 'info',
  active: true,
  target: 'all',
  showOnce: true,
  priority: 0,
  startsAt: '2026-12-22T00:00:00.000Z',
  endsAt: null,
};

let server: Server;

const send = (method: 'POST' | 'PATCH', body: unknown) =>
  fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${method === 'PATCH' ? 'aviso-1' : ''}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  const app = express().use(express.json()).use(announcementsRoutes);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/announcements', () => {
  it('guarda el alcance global que exige OMP', async () => {
    const res = await send('POST', { ...baseBody, scope: 'global' });

    expect(res.status).toBe(200);
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ scope: 'global', congregationIds: [] }));
  });

  it('guarda las congregaciones elegidas sin duplicados', async () => {
    const res = await send('POST', { ...baseBody, scope: 'congregation', congregationIds: ['a', 'b', 'a'] });

    expect(res.status).toBe(200);
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'congregation', congregationIds: ['a', 'b'] }),
    );
  });

  it.each([
    ['sin alcance', {}],
    ['con un alcance desconocido', { scope: 'todos' }],
    ['por congregación sin congregaciones', { scope: 'congregation', congregationIds: [] }],
  ])('rechaza un aviso %s', async (_caso, audience) => {
    const res = await send('POST', { ...baseBody, ...audience });

    expect(res.status).toBe(400);
    expect(add).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/announcements/:id', () => {
  it('vacía las congregaciones al pasar a global', async () => {
    const res = await send('PATCH', { scope: 'global', congregationIds: ['a'] });

    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ scope: 'global', congregationIds: [] }));
  });

  it('no toca el alcance si no se envía', async () => {
    const res = await send('PATCH', { active: false });

    expect(res.status).toBe(200);
    expect(update.mock.calls[0][0]).not.toHaveProperty('scope');
    expect(update.mock.calls[0][0]).not.toHaveProperty('congregationIds');
  });

  it('rechaza congregaciones sin alcance', async () => {
    const res = await send('PATCH', { congregationIds: ['a'] });

    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});
