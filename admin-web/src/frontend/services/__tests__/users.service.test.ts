import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '../../lib/apiClient';
import { getUsersByCongregation } from '../users.service';

vi.mock('../../lib/apiClient', () => ({ apiFetch: vi.fn() }));

const PAGE_SIZE = 270;
const apiFetchMock = vi.mocked(apiFetch);

// Responde como GET /api/congregations/:id/users: ordena por id y pagina con cursor.
function mockUsersApi(total: number) {
  const users = Array.from({ length: total }, (_, index) => {
    const id = `u${String(index).padStart(4, '0')}`;
    return { id, uid: id, displayName: `Usuario ${total - index}` };
  });

  apiFetchMock.mockImplementation(async (input) => {
    const cursor = new URL(input).searchParams.get('cursor');
    const start = cursor ? users.findIndex((user) => user.id === cursor) + 1 : 0;
    const page = users.slice(start, start + PAGE_SIZE);
    const nextCursor = page.length === PAGE_SIZE ? page[page.length - 1].id : null;
    return Response.json({ users: page, nextCursor });
  });
}

describe('getUsersByCongregation', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    vi.stubGlobal('window', { location: { origin: 'http://localhost' } });
  });

  it.each([
    [0, 1],
    [200, 1],
    [269, 1],
    [270, 2],
    [600, 3],
  ])('devuelve los %i usuarios en %i peticiones', async (total, requests) => {
    mockUsersApi(total);

    const users = await getUsersByCongregation('c1');

    expect(new Set(users.map((user) => user.id)).size).toBe(total);
    expect(users).toHaveLength(total);
    expect(apiFetchMock).toHaveBeenCalledTimes(requests);
  });

  it('conserva el filtro en todas las páginas', async () => {
    mockUsersApi(300);

    await getUsersByCongregation('c1', 'active');

    const statuses = apiFetchMock.mock.calls.map(([input]) => new URL(input).searchParams.get('status'));
    expect(statuses).toEqual(['active', 'active']);
  });

  it('ordena por nombre el conjunto completo, no cada página', async () => {
    mockUsersApi(300);

    const names = (await getUsersByCongregation('c1')).map((user) => user.displayName ?? '');

    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
  });

  it('falla si una página falla, en vez de devolver una lista incompleta', async () => {
    mockUsersApi(300);
    const respond = apiFetchMock.getMockImplementation()!;
    apiFetchMock.mockImplementation(async (input) =>
      input.includes('cursor=') ? new Response(null, { status: 500 }) : respond(input));

    await expect(getUsersByCongregation('c1')).rejects.toThrow();
  });
});
