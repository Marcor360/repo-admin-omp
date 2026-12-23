import { beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ currentUser: null as null | { getIdToken: () => Promise<string> } }));
vi.mock('../../firebase/firebase', () => ({ auth }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));

import { abortPendingRequests, apiFetch } from '../apiClient';

const fetchMock = vi.fn((_input: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
  init.signal!.throwIfAborted();
  init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
}));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  auth.currentUser = { getIdToken: async () => 'token' };
});

it('sin sesión no contacta al servidor', async () => {
  auth.currentUser = null;

  await expect(apiFetch('/api/me')).rejects.toThrow('La sesión está cerrada.');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('al cerrar sesión cancela las peticiones en curso y permite otras después', async () => {
  const pending = apiFetch('/api/users');
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

  abortPendingRequests();
  await expect(pending).rejects.toThrow();

  fetchMock.mockResolvedValueOnce(new Response('{}'));
  expect((await apiFetch('/api/me')).ok).toBe(true);
});
