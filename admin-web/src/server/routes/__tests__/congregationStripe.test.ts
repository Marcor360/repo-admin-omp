import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { docs, updates, stripeState } = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  updates: [] as { path: string; data: Record<string, unknown> }[],
  stripeState: { client: null as unknown },
}));

vi.mock('../../firebaseAdmin', () => {
  const docRef = (path: string) => ({
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path), ref: docRef(path) }),
    update: async (data: Record<string, unknown>) => { updates.push({ path, data }); },
    // Primer paso del borrado: fallar aquí prueba que ya se pasó de Stripe.
    set: async () => { throw new Error(`escritura en ${path}`); },
    collection: (name: string) => collectionRef(`${path}/${name}`),
  });
  const collectionRef = (path: string) => ({ doc: (id: string) => docRef(`${path}/${id}`) });
  return { db: { collection: collectionRef }, adminAuth: {} };
});
vi.mock('../../utils/auditLog', () => ({ writeAuditLog: async () => undefined }));
vi.mock('../../middleware/requireOwner', () => ({
  requireOwner: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../../utils/stripeClient', () => ({ getStripe: () => stripeState.client }));

import congregationsRoutes from '../congregations.routes';

const ROOT = 'congregations/c1';
const PRIVATE_BILLING = 'congregations/c1/private/billing';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = express().use(express.json()).use('/api/congregations', congregationsRoutes);
  await new Promise<void>((resolve) => { server = app.listen(0, () => resolve()); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/congregations`;
});
afterAll(() => { server.close(); });

beforeEach(() => {
  docs.clear();
  updates.length = 0;
  stripeState.client = null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const request = (method: string, path: string, body?: unknown) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const deleteCongregation = () => request('DELETE', '/c1', { confirmName: 'Centro' });

function useStripe(status: string) {
  const subscriptions = {
    retrieve: vi.fn(async (id: string) => ({ id, status })),
    cancel: vi.fn(async (id: string) => ({ id, status: 'canceled' })),
  };
  stripeState.client = { subscriptions };
  return subscriptions;
}

describe('DELETE /:id con suscripción de Stripe', () => {
  beforeEach(() => {
    docs.set(ROOT, { name: 'Centro', billing: { billingMode: 'paid' } });
    docs.set(PRIVATE_BILLING, { stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' });
  });

  it('cancela la suscripción guardada en private/billing', async () => {
    const subscriptions = useStripe('active');
    await deleteCongregation();
    expect(subscriptions.cancel).toHaveBeenCalledExactlyOnceWith('sub_1');
  });

  it('cancela la suscripción que sigue en el documento raíz sin migrar', async () => {
    docs.set(ROOT, { name: 'Centro', billing: { stripeSubscriptionId: 'sub_legacy' } });
    docs.delete(PRIVATE_BILLING);
    const subscriptions = useStripe('past_due');
    await deleteCongregation();
    expect(subscriptions.cancel).toHaveBeenCalledExactlyOnceWith('sub_legacy');
  });

  it('sigue con el borrado si la suscripción ya estaba cancelada', async () => {
    const subscriptions = useStripe('canceled');
    const res = await deleteCongregation();
    expect(subscriptions.cancel).not.toHaveBeenCalled();
    expect((await res.json()).error).toBe('escritura en deletedCongregations/c1');
  });

  it('aborta con 409 si Stripe no está configurado', async () => {
    expect((await deleteCongregation()).status).toBe(409);
  });

  it('aborta con 409 si Stripe no encuentra la suscripción', async () => {
    const subscriptions = useStripe('active');
    subscriptions.retrieve.mockRejectedValue(new Error('No such subscription'));
    expect((await deleteCongregation()).status).toBe(409);
  });
});

describe('GET /:id/billing/stripe', () => {
  it('devuelve los identificadores de private/billing', async () => {
    docs.set(ROOT, { name: 'Centro' });
    docs.set(PRIVATE_BILLING, { stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1', lastInvoiceId: 'in_1' });
    const res = await request('GET', '/c1/billing/stripe');
    expect(await res.json()).toEqual({ customerId: 'cus_1', subscriptionId: 'sub_1' });
  });

  it('responde 404 si la congregación no existe', async () => {
    expect((await request('GET', '/c1/billing/stripe')).status).toBe(404);
  });
});

describe('PATCH /:id/billing', () => {
  it('no escribe identificadores de Stripe en el documento raíz', async () => {
    docs.set(ROOT, { name: 'Centro' });
    const res = await request('PATCH', '/c1/billing', {
      billingMode: 'paid', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1', stripePriceId: 'price_1',
    });
    expect(res.status).toBe(200);
    expect(Object.keys(updates[0].data).filter((key) => key.includes('stripe'))).toEqual([]);
  });
});
