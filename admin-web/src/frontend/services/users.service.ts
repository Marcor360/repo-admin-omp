import type { AppUser, NewUserPayload, UpdateUserPayload, UserCredentials, UserFilter } from '../types/user.types';
import { getUserDisplayName } from '../utils/userDisplay';
import { ERROR_MESSAGES } from '../constants/messages';
import { apiFetch } from '../lib/apiClient';

function sortUsersByDisplayName(users: AppUser[]): AppUser[] {
  return [...users].sort((a, b) => getUserDisplayName(a).localeCompare(getUserDisplayName(b), 'es'));
}

export async function getUsersByCongregation(
  congregationId: string,
  filter: UserFilter = 'all',
): Promise<AppUser[]> {
  const url = new URL(`/api/congregations/${congregationId}/users`, window.location.origin);
  if (filter === 'active' || filter === 'inactive') {
    url.searchParams.append('status', filter);
  } else if (filter === 'admins') {
    url.searchParams.append('role', 'admin');
  } else if (filter === 'supervisors') {
    url.searchParams.append('role', 'supervisor');
  } else if (filter === 'users') {
    url.searchParams.append('role', 'user');
  }

  const users: AppUser[] = [];
  let cursor: string | null = null;

  do {
    if (cursor) url.searchParams.set('cursor', cursor);
    const res = await apiFetch(url.toString());
    if (!res.ok) throw new Error(ERROR_MESSAGES.loadUsers);
    const page: { users: AppUser[]; nextCursor: string | null } = await res.json();
    users.push(...page.users);
    cursor = page.nextCursor;
  } while (cursor);

  return sortUsersByDisplayName(users);
}

export async function getActiveUsersByCongregation(congregationId: string): Promise<AppUser[]> {
  return getUsersByCongregation(congregationId, 'active');
}

export async function getAdminsByCongregation(congregationId: string): Promise<AppUser[]> {
  return getUsersByCongregation(congregationId, 'admins');
}

export async function getSupervisorsByCongregation(congregationId: string): Promise<AppUser[]> {
  return getUsersByCongregation(congregationId, 'supervisors');
}

export async function getUserById(_uid: string): Promise<AppUser | null> {
  console.warn('getUserById ya no realiza llamadas directas. Busca en el array local.');
  return null;
}

export interface GlobalUsersFilters {
  search: string;
  congregationId: string;
  status: '' | 'active' | 'inactive';
  role: '' | 'admin' | 'supervisor' | 'user';
}

export interface GlobalUsersPage {
  users: AppUser[];
  nextCursor: string | null;
  /** La búsqueda encontró más usuarios de los que devuelve. */
  truncated: boolean;
}

/** Página de usuarios de todas las congregaciones. */
export async function getAllUsers(
  filters: GlobalUsersFilters,
  cursor?: string,
): Promise<GlobalUsersPage> {
  const params = new URLSearchParams(Object.entries({ ...filters, cursor: cursor ?? '' }).filter(([, value]) => value));
  const res = await apiFetch(`/api/users?${params}`);
  if (!res.ok) throw new Error(ERROR_MESSAGES.loadUsers);
  return res.json();
}

export async function createUser(congregationId: string, user: NewUserPayload): Promise<UserCredentials> {
  const res = await apiFetch(`/api/congregations/${congregationId}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || ERROR_MESSAGES.createUser);
  return body;
}

export async function updateUser(
  congregationId: string,
  userId: string,
  payload: UpdateUserPayload,
): Promise<AppUser> {
  const res = await apiFetch(`/api/congregations/${congregationId}/users/${userId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || ERROR_MESSAGES.updateUser);
  }
  return res.json();
}

export async function changeUserPassword(
  congregationId: string,
  userId: string,
  password: string,
): Promise<void> {
  const res = await apiFetch(`/api/congregations/${congregationId}/users/${userId}/password`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || ERROR_MESSAGES.changePassword);
  }
}

export async function deleteUser(congregationId: string, userId: string): Promise<void> {
  const res = await apiFetch(`/api/congregations/${congregationId}/users/${userId}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || ERROR_MESSAGES.deleteUser);
  }
}

export function clearUserCache() {}
