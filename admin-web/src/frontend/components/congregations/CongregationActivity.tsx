import { useCallback } from 'react';
import { useResource } from '../../hooks/useResource';
import { getCongregationActivity } from '../../services/metrics.service';
import { describeAction, describeDetail } from '../../utils/activityText';
import { formatDate } from '../../utils/formatDate';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { LoadingState } from '../ui/LoadingState';

export function CongregationActivity({ congregationId }: { congregationId: string }) {
  const { data, error, reload } = useResource(useCallback(() => getCongregationActivity(congregationId), [congregationId]));

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Cargando actividad..." />;
  if (data.entries.length === 0) {
    return <EmptyState title="Sin actividad" description="Los cambios que hagas en esta congregación aparecerán aquí." />;
  }

  return (
    <ul className="plain-list">
      {data.entries.map(({ id, action, metadata, actor, createdAtMillis }) => (
        <li key={id}>
          <div>
            <strong>{describeAction(action, metadata)}</strong>
            <small>{[describeDetail(metadata), actor].filter(Boolean).join(' · ')}</small>
          </div>
          <time dateTime={new Date(createdAtMillis).toISOString()}>{formatDate(new Date(createdAtMillis))}</time>
        </li>
      ))}
    </ul>
  );
}
