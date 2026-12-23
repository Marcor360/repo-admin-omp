import type { ActivityEntry, BillingMetrics, UsageMetrics, UsageRange } from '../../shared/contracts/metrics';
import { ERROR_MESSAGES } from '../constants/messages';
import { apiFetch } from '../lib/apiClient';

async function getJson<T>(path: string, fallbackMessage: string): Promise<T> {
  const res = await apiFetch(path);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || fallbackMessage);
  }
  return res.json();
}

export const getUsageMetrics = (days: UsageRange) =>
  getJson<UsageMetrics>(`/api/metrics/usage?days=${days}`, ERROR_MESSAGES.loadUsage);

export const getBillingMetrics = () =>
  getJson<BillingMetrics>('/api/metrics/billing', ERROR_MESSAGES.loadPayments);

export interface ActivityPage {
  entries: ActivityEntry[];
  nextBefore: number | null;
}

export const getActivity = (before?: number) =>
  getJson<ActivityPage>(`/api/activity${before ? `?before=${before}` : ''}`, ERROR_MESSAGES.loadActivity);

export interface CongregationActivityEntry {
  id: string;
  actor: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAtMillis: number;
}

export const getCongregationActivity = (congregationId: string) =>
  getJson<{ entries: CongregationActivityEntry[] }>(`/api/congregations/${congregationId}/activity`, ERROR_MESSAGES.loadActivity);
