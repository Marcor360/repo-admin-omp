import type { CongregationStats, GlobalStats } from '../types/stats.types';
import type { AppUser } from '../types/user.types';
import { ERROR_MESSAGES } from '../constants/messages';
import { apiFetch } from '../lib/apiClient';

export async function getGlobalStats(): Promise<GlobalStats> {
  const res = await apiFetch('/api/dashboard/stats');
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || ERROR_MESSAGES.loadStats);
  }
  return res.json();
}

export function countUsers(users: AppUser[]): CongregationStats {
  let activeUsers = 0;
  let inactiveUsers = 0;
  let admins = 0;
  let supervisors = 0;
  let regularUsers = 0;

  for (const user of users) {
    if (user.isActive) {
      activeUsers++;
      if (user.role === 'admin') admins++;
      else if (user.role === 'supervisor') supervisors++;
      else regularUsers++;
    } else {
      inactiveUsers++;
    }
  }

  return {
    activeUsers,
    inactiveUsers,
    admins,
    supervisors,
    regularUsers,
  };
}
