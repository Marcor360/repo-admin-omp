import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../../firebaseAdmin';
import congregationsRouter from '../congregations.routes';
import usersRouter from '../users.routes';

vi.mock('../../firebaseAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../firebaseAdmin')>()),
  adminAuth: { getUser: async () => ({ disabled: false }) },
}));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

// Requiere el emulador de Firestore (FIRESTORE_EMULATOR_HOST).
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('coordinador y secretario', () => {
  const firestore = db!;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express()
      .use(express.json())
      .use('/congregations/:id/users', usersRouter)
      .use('/congregations', congregationsRouter);
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/congregations`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  async function seed() {
    const congregation = firestore.collection('congregations').doc();
    const id = congregation.id;
    const [ana, leo] = [`${id}-ana`, `${id}-leo`];
    await congregation.set({ name: 'Centro', leadership: { coordinatorUserId: leo } });
    await firestore.collection('users').doc(ana).set({
      congregationId: id, isActive: true, displayName: 'Ana', role: 'admin', servicePosition: 'coordinador',
    });
    await firestore.collection('users').doc(leo).set({
      congregationId: id, isActive: true, displayName: 'Leo', role: 'supervisor', permissions: { limpieza: { view: true } },
      privileges: { isRegularPioneer: true },
    });
    return { id, ana, leo };
  }

  const patch = (path: string, body: unknown) => fetch(`${baseUrl}/${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const getJson = async (path: string) => (await fetch(`${baseUrl}/${path}`)).json();
  const getUser = async (id: string) => (await firestore.collection('users').doc(id).get()).data()!;

  it('lee los cargos de OMP y no la copia antigua del panel', async () => {
    const { id, ana } = await seed();

    expect((await getJson(id)).leadership).toEqual({ secretaryUserId: null, coordinatorUserId: ana });
  });

  it('traspasa el cargo en los perfiles y lo refleja en el detalle y en el listado', async () => {
    const { id, ana, leo } = await seed();

    expect((await patch(`${id}/leadership`, { coordinatorUserId: leo })).status).toBe(200);

    expect(await getUser(leo)).toMatchObject({
      role: 'admin', servicePosition: 'coordinador', serviceAssignmentKeys: ['coordinador:'],
      privileges: { isRegularPioneer: true, isElder: true, isMinisterialServant: false },
    });
    expect(await getUser(leo)).not.toHaveProperty('permissions');
    expect(await getUser(ana)).not.toHaveProperty('servicePosition');
    expect((await getUser(ana)).role).toBe('admin');
    expect((await firestore.collection('congregations').doc(id).get()).data()).not.toHaveProperty('leadership');

    expect((await getJson(id)).leadership.coordinatorUserId).toBe(leo);
    const list: { id: string }[] = await getJson('');
    expect(list.find((item) => item.id === id)).toMatchObject({ coordinatorName: 'Leo', secretaryName: 'Sin asignar' });
  });

  it('rechaza a un usuario de otra congregación sin escribir nada', async () => {
    const [first, second] = [await seed(), await seed()];

    expect((await patch(`${first.id}/leadership`, { coordinatorUserId: second.leo })).status).toBe(409);
    expect((await getUser(first.ana)).servicePosition).toBe('coordinador');
    expect((await getUser(second.leo)).role).toBe('supervisor');
  });

  it('impide quitar el rol admin a quien tiene el cargo', async () => {
    const { id, ana } = await seed();

    const response = await patch(`${id}/users/${ana}`, { firstName: 'Ana', lastName: 'Ruiz', role: 'user', isActive: true });

    expect(response.status).toBe(409);
    expect((await getUser(ana)).role).toBe('admin');
  });
});
