import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { Timestamp } from 'firebase-admin/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityEntry, BillingMetrics, UsageMetrics } from '../../../shared/contracts/metrics';

const auth = vi.hoisted(() => ({
  getUserByEmail: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  listUsers: vi.fn(),
}));

vi.mock('../../firebaseAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../firebaseAdmin')>()),
  adminAuth: auth,
}));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (req: { userEmail?: string }, _res: unknown, next: () => void) => {
    req.userEmail = 'owner@example.com';
    next();
  },
}));

import { db } from '../../firebaseAdmin';
import { usageDates } from '../../domain/usage';
import { usageCache } from '../../utils/adminReadCaches';
import activityRoutes from '../activity.routes';
import congregationsRoutes from '../congregations.routes';
import globalUsersRoutes from '../globalUsers.routes';
import metricsRoutes from '../metrics.routes';
import usersRoutes from '../users.routes';

const NEW_USER = { firstName: 'José', lastName: 'Peña', role: 'user' };

// Requiere el emulador de Firestore: npm run test:emulator
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('administración general', () => {
  const firestore = db!;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express().use(express.json())
      .use('/congregations/:id/users', usersRoutes)
      .use('/congregations', congregationsRoutes)
      .use('/users', globalUsersRoutes)
      .use('/metrics', metricsRoutes)
      .use('/activity', activityRoutes);
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    vi.resetAllMocks();
    usageCache.clear();
    auth.getUserByEmail.mockRejectedValue(Object.assign(new Error('missing'), { code: 'auth/user-not-found' }));
    auth.createUser.mockImplementation(async () => ({ uid: randomUUID() }));
    auth.deleteUser.mockResolvedValue(undefined);
  });

  async function seedCongregation(data: Record<string, unknown> = {}) {
    const ref = firestore.collection('congregations').doc();
    await ref.set({ name: `Norte ${ref.id}`, domain: `${ref.id.toLowerCase()}.com`, billing: { planKey: 'omp_80' }, ...data });
    return ref;
  }

  async function seedUsers(congregationId: string, users: Record<string, unknown>[]) {
    const refs = users.map(() => firestore.collection('users').doc());
    await Promise.all(refs.map((ref, index) => ref.set({ congregationId, isActive: true, role: 'user', ...users[index] })));
    return refs.map(({ id }) => id);
  }

  const get = async <T>(path: string): Promise<T> => {
    const response = await fetch(baseUrl + path);
    expect(response.status).toBe(200);
    return response.json() as Promise<T>;
  };

  const createUser = (congregationId: string) => fetch(`${baseUrl}/congregations/${congregationId}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(NEW_USER),
  });

  it('crea la congregación con el coordinador como primera cuenta, que cuenta en el plan', async () => {
    const name = `Sur ${randomUUID()}`;
    const create = (coordinator?: object) => fetch(`${baseUrl}/congregations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, coordinator }),
    });

    expect((await create()).status).toBe(400);

    const response = await create({ firstName: 'Ana', lastName: 'Ruiz' });
    expect(response.status).toBe(201);
    const { congregation, firstAdmin } = await response.json() as {
      congregation: { id: string; domain: string }; firstAdmin: { uid: string; email: string };
    };
    expect(firstAdmin.email).toBe(`anaruiz@${congregation.domain}`);

    const profile = (await firestore.collection('users').doc(firstAdmin.uid).get()).data()!;
    expect(profile).toMatchObject({
      role: 'admin', isActive: true, congregationId: congregation.id, displayName: 'Ana Ruiz',
      servicePosition: 'coordinador', serviceAssignmentKeys: ['coordinador:'], isElder: true,
    });
    expect(profile.isSystemUser).toBeUndefined();

    const list = await get<{ id: string; activeUsersCount: number; coordinatorName: string }[]>('/congregations');
    expect(list.find(({ id }) => id === congregation.id)).toMatchObject({ activeUsersCount: 1, coordinatorName: 'Ana Ruiz' });

    expect((await create({ firstName: 'Leo', lastName: 'Paz' })).status).toBe(409);
  });

  it('no deja una congregación sin cuenta si falla el alta del coordinador', async () => {
    auth.createUser.mockRejectedValue(new Error('auth caído'));
    const name = `Oeste ${randomUUID()}`;
    const response = await fetch(`${baseUrl}/congregations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, coordinator: { firstName: 'Ana', lastName: 'Ruiz' } }),
    });

    expect(response.status).toBe(500);
    expect((await firestore.collection('congregations').where('name', '==', name).get()).empty).toBe(true);
  });

  it('da de alta a un usuario con el perfil que espera OMP y lo registra en la actividad', async () => {
    const congregation = await seedCongregation();
    const domain = congregation.id.toLowerCase() + '.com';

    const response = await createUser(congregation.id);

    expect(response.status).toBe(201);
    const { uid, email, password } = await response.json();
    expect(email).toBe(`josepena@${domain}`);
    expect(password).toHaveLength(12);
    expect((await firestore.collection('users').doc(uid).get()).data()).toMatchObject({
      ...NEW_USER, uid, email, emailKey: email, isActive: true, status: 'active',
      congregationId: congregation.id, congregationDomain: domain, createdBy: 'owner@example.com',
    });

    const { entries } = await get<{ entries: ActivityEntry[] }>('/activity');
    const entry = entries.find(({ target }) => target === congregation.id);
    expect(entry).toMatchObject({ action: 'user_created', actor: 'owner@example.com' });
    expect(JSON.stringify(entry)).not.toContain(password);
  });

  it('con el plan lleno responde 409 y retira la cuenta de acceso', async () => {
    const congregation = await seedCongregation();
    await seedUsers(congregation.id, Array.from({ length: 100 }, () => ({})));

    const response = await createUser(congregation.id);

    expect(response.status).toBe(409);
    expect(auth.deleteUser).toHaveBeenCalledOnce();
  });

  it('filtra y busca usuarios de todas las congregaciones', async () => {
    const [north, south] = [await seedCongregation(), await seedCongregation()];
    const tag = `Zz${randomUUID().slice(0, 6)}`;
    const [admin] = await seedUsers(north.id, [{ displayName: `${tag} Uno`, role: 'admin' }, { displayName: `${tag} Dos`, isActive: false }]);
    await seedUsers(south.id, [{ displayName: `${tag} Tres` }]);
    const ids = async (query: string) => (await get<{ users: { id: string }[] }>(`/users?${query}`)).users.map(({ id }) => id);

    expect(await ids(`search=${tag}`)).toHaveLength(3);
    expect(await ids(`search=${tag}&congregationId=${north.id}&status=active`)).toEqual([admin]);
    expect(await ids(`congregationId=${north.id}&role=admin&status=active`)).toEqual([admin]);
    expect(await ids(`search=uno&congregationId=${north.id}`)).toEqual([admin]);
  });

  it('agrega el uso por congregación sin exponer cuentas', async () => {
    const congregation = await seedCongregation();
    const [uid] = await seedUsers(congregation.id, [{}]);
    auth.listUsers.mockResolvedValue({ users: [{ uid, metadata: { lastRefreshTime: new Date().toISOString() } }] });
    const today = usageDates(1, Date.now())[0];
    await firestore.collection('usageDaily').doc(today).set({ hours: { '08': { [congregation.id]: 4 } } });

    const usage = await get<UsageMetrics>('/metrics/usage?days=7');

    expect(usage.congregations.find(({ id }) => id === congregation.id)).toMatchObject({ active24h: 1, personHours: 4 });
    expect(usage.byHour[8]).toBe(4);
    expect(JSON.stringify(usage)).not.toContain(uid);
  });

  it('reúne los pagos de todas las congregaciones, el más reciente primero', async () => {
    const congregation = await seedCongregation({ billing: { planKey: 'omp_150', status: 'active' } });
    const history = congregation.collection('billingHistory');
    const event = (type: string, daysAgo: number) => history.add({
      type, status: 'paid', amount: 120, currency: 'mxn', createdAt: Timestamp.fromMillis(Date.now() - daysAgo * 86_400_000),
    });
    const [old, recent] = await Promise.all([event('invoice.paid', 40), event('invoice.paid', 2), event('invoice.paid', 200), event('customer.subscription.updated', 1)]);

    const billing = await get<BillingMetrics>('/metrics/billing');

    expect(billing.payments.filter(({ congregationId }) => congregationId === congregation.id).map(({ id }) => id)).toEqual([recent.id, old.id]);
    expect(billing.congregations.find(({ id }) => id === congregation.id)).toMatchObject({ situation: 'paying', priceMxn: 120 });
  });
});
