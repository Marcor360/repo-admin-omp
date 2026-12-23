import { useCallback, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { CongregationActivity } from '../components/congregations/CongregationActivity';
import { CongregationStatusBadge } from '../components/congregations/CongregationStatusBadge';
import { CongregationSummary } from '../components/congregations/CongregationSummary';
import { LeadershipPanel } from '../components/congregations/LeadershipPanel';
import { CreateUserModal } from '../components/users/CreateUserModal';
import { CredentialsModal } from '../components/users/CredentialsModal';
import { UserManagementTable } from '../components/users/UserManagementTable';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { SectionCard } from '../components/ui/SectionCard';
import { Select } from '../components/ui/Select';
import { Tabs } from '../components/ui/Tabs';
import { ERROR_MESSAGES } from '../constants/messages';
import { useResource } from '../hooks/useResource';
import { exportCongregationExcel, getCongregationById, updateCongregationLeadership } from '../services/congregations.service';
import { countUsers } from '../services/stats.service';
import { getUsersByCongregation } from '../services/users.service';
import type { CongregationLeadership } from '../types/congregation.types';
import type { AppUser, UserCredentials, UserFilter } from '../types/user.types';
import { normalizeText } from '../utils/normalizeText';
import { getUserDisplayName } from '../utils/userDisplay';

const USER_FILTERS: Record<UserFilter, { label: string; matches: (user: AppUser) => boolean }> = {
  all: { label: 'Todos', matches: () => true },
  active: { label: 'Activos', matches: ({ isActive }) => isActive === true },
  inactive: { label: 'Inactivos', matches: ({ isActive }) => isActive === false },
  admins: { label: 'Administradores', matches: ({ role }) => role === 'admin' },
  supervisors: { label: 'Supervisores', matches: ({ role }) => role === 'supervisor' },
  users: { label: 'Usuarios', matches: ({ role }) => role === 'user' },
};

async function loadDetail(congregationId: string) {
  const [congregation, users] = await Promise.all([getCongregationById(congregationId), getUsersByCongregation(congregationId)]);
  if (!congregation) throw new Error(ERROR_MESSAGES.congregationNotFound);
  return { congregation, users };
}

export function CongregationDetailPage() {
  const { congregationId = '' } = useParams<{ congregationId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, loading, error, reload } = useResource(useCallback(() => loadDetail(congregationId), [congregationId]));

  const [filter, setFilter] = useState<UserFilter>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<'leadership' | 'export' | null>(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState<UserCredentials | null>(null);

  const visibleUsers = useMemo(() => {
    const term = normalizeText(search);
    return (data?.users ?? []).filter((user) =>
      USER_FILTERS[filter].matches(user) && normalizeText(`${getUserDisplayName(user)} ${user.email ?? ''}`).includes(term));
  }, [data, filter, search]);

  if (!data) return error ? <ErrorState message={error} onRetry={reload} /> : <LoadingState label="Cargando congregación..." />;

  const { congregation, users } = data;
  const activeUsers = users.filter(({ isActive }) => isActive);

  function handleChanged(message: string) {
    setNotice(message);
    reload();
  }

  async function run(task: 'leadership' | 'export', operation: () => Promise<void>) {
    setBusy(task);
    setActionError('');
    try {
      await operation();
    } catch (runError) {
      setActionError(runError instanceof Error ? runError.message : ERROR_MESSAGES.unexpected);
    } finally {
      setBusy(null);
    }
  }

  const saveLeadership = (leadership: CongregationLeadership) => run('leadership', async () => {
    await updateCongregationLeadership(congregationId, leadership);
    handleChanged('Coordinador y secretario actualizados.');
  });

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <Link to="/congregations" className="muted-link">← Congregaciones</Link>
          <h1 className="title-with-badge">{congregation.name} <CongregationStatusBadge isActive={congregation.isActive} /></h1>
        </div>
        <div className="toolbar">
          <Button type="button" variant="secondary" disabled={loading} onClick={reload}>{loading ? 'Actualizando…' : 'Actualizar'}</Button>
          <Button type="button" variant="secondary" disabled={busy === 'export'}
            onClick={() => void run('export', () => exportCongregationExcel(congregationId, congregation.name))}>
            {busy === 'export' ? 'Exportando…' : 'Descargar Excel'}
          </Button>
        </div>
      </div>

      {notice ? <div className="notice success" role="status">{notice}</div> : null}
      {error || actionError ? <ErrorState message={error || actionError} onRetry={error ? reload : undefined} /> : null}

      <Tabs
        activeTabId={searchParams.get('vista') ?? 'resumen'}
        onChange={(vista) => setSearchParams({ vista }, { replace: true })}
        items={[
          {
            id: 'resumen',
            label: 'Resumen',
            content: <CongregationSummary congregation={congregation} stats={countUsers(users)} activeUsers={activeUsers} />,
          },
          {
            id: 'usuarios',
            label: `Usuarios (${users.length})`,
            content: (
              <div className="page-stack">
                <div className="filter-bar">
                  <Input id="detail-user-search" type="search" label="Buscar" placeholder="Nombre o correo" value={search} onChange={(event) => setSearch(event.target.value)} />
                  <Select id="detail-user-filter" label="Mostrar" value={filter} onChange={(event) => setFilter(event.target.value as UserFilter)}
                    options={Object.entries(USER_FILTERS).map(([value, { label }]) => ({ label, value }))} />
                  <Button type="button" onClick={() => setCreating(true)}>Nuevo usuario</Button>
                </div>
                <UserManagementTable users={visibleUsers} onChanged={handleChanged} />
              </div>
            ),
          },
          {
            id: 'liderazgo',
            label: 'Coordinador y secretario',
            content: <LeadershipPanel congregation={congregation} activeUsers={activeUsers} loading={busy === 'leadership'} onSave={saveLeadership} />,
          },
          {
            id: 'actividad',
            label: 'Actividad',
            content: (
              <SectionCard title="Actividad" description="Cambios hechos en esta congregación desde el panel.">
                <CongregationActivity congregationId={congregationId} />
              </SectionCard>
            ),
          },
        ]}
      />

      {creating ? (
        <CreateUserModal
          congregations={[{ id: congregationId, name: congregation.name }]}
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setCreating(false);
            setCredentials(created);
            reload();
          }}
        />
      ) : null}
      <CredentialsModal title="Usuario creado" credentials={credentials} onClose={() => setCredentials(null)} />
    </section>
  );
}
