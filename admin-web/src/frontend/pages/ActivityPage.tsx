import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ActivityEntry } from '../../shared/contracts/metrics';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { ERROR_MESSAGES } from '../constants/messages';
import { getActivity } from '../services/metrics.service';
import { describeAction, describeDetail } from '../utils/activityText';
import { formatDate } from '../utils/formatDate';

/** Acciones cuyo destino no es una congregación que se pueda abrir. */
const hasCongregationPage = ({ action, targetName }: ActivityEntry) =>
  Boolean(targetName) && action !== 'congregation_deleted' && !action.startsWith('announcement_');

export function ActivityPage() {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (before?: number) => {
    setLoading(true);
    setError('');
    try {
      const page = await getActivity(before);
      setEntries((current) => (before ? [...current, ...page.entries] : page.entries));
      setNextBefore(page.nextBefore);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : ERROR_MESSAGES.loadActivity);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <h1>Actividad</h1>
          <p>Qué se hizo desde este panel, quién lo hizo y cuándo.</p>
        </div>
        <Button type="button" variant="secondary" disabled={loading} onClick={() => void load()}>
          {loading ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </div>

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {loading && entries.length === 0 ? <LoadingState label="Cargando actividad..." /> : null}
      {!loading && !error && entries.length === 0 ? (
        <EmptyState title="Sin actividad" description="Los cambios que hagas desde el panel aparecerán aquí." />
      ) : null}

      {entries.length > 0 ? (
        <div className="table-wrap">
          <table className="responsive-table">
            <thead><tr><th>Fecha</th><th>Acción</th><th>Sobre</th><th>Detalle</th><th>Quién</th></tr></thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td data-label="Fecha">{formatDate(new Date(entry.createdAt))}</td>
                  <td data-label="Acción"><strong>{describeAction(entry.action, entry.metadata)}</strong></td>
                  <td data-label="Sobre">
                    {hasCongregationPage(entry)
                      ? <Link className="table-link" to={`/congregations/${entry.target}`}>{entry.targetName}</Link>
                      : entry.targetName ?? '—'}
                  </td>
                  <td data-label="Detalle">{describeDetail(entry.metadata) || '—'}</td>
                  <td data-label="Quién">{entry.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {nextBefore ? (
        <div className="actions-center">
          <Button type="button" variant="secondary" disabled={loading} onClick={() => void load(nextBefore)}>Cargar más</Button>
        </div>
      ) : null}
    </section>
  );
}
