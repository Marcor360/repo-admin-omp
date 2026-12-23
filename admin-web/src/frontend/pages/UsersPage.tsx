import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CreateUserModal } from '../components/users/CreateUserModal';
import { CredentialsModal } from '../components/users/CredentialsModal';
import { UserManagementTable } from '../components/users/UserManagementTable';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Select } from '../components/ui/Select';
import { ERROR_MESSAGES } from '../constants/messages';
import { useResource } from '../hooks/useResource';
import { getCongregations } from '../services/congregations.service';
import { getAllUsers, type GlobalUsersFilters } from '../services/users.service';
import type { AppUser, UserCredentials } from '../types/user.types';

const NO_FILTERS: GlobalUsersFilters = { search: '', congregationId: '', status: '', role: '' };
const SEARCH_DELAY_MS = 350;

export function UsersPage() {
  const congregations = useResource(getCongregations);
  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const firstPage = useResource(useCallback(() => getAllUsers(filters), [filters]));
  const [extra, setExtra] = useState<{ users: AppUser[]; nextCursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState<UserCredentials | null>(null);

  // Cada página nueva de resultados descarta las que se habían añadido con «Cargar más».
  const shownPage = useRef(firstPage.data);
  useEffect(() => {
    shownPage.current = firstPage.data;
    setExtra(null);
  }, [firstPage.data]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setFilters((current) => (current.search === searchText.trim() ? current : { ...current, search: searchText.trim() })),
      SEARCH_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const names = useMemo(
    () => new Map((congregations.data ?? []).map(({ id, name }) => [id, name])),
    [congregations.data],
  );
  const users = [...(firstPage.data?.users ?? []), ...(extra?.users ?? [])];
  const nextCursor = extra ? extra.nextCursor : firstPage.data?.nextCursor;
  const hasFilters = Object.values(filters).some(Boolean);

  const filterBy = (field: 'congregationId' | 'status' | 'role') => ({
    value: filters[field],
    onChange: (event: { target: { value: string } }) =>
      setFilters((current) => ({ ...current, [field]: event.target.value } as GlobalUsersFilters)),
  });

  async function loadMore() {
    if (!nextCursor) return;
    const requestedFrom = firstPage.data;
    setLoadingMore(true);
    setError('');
    try {
      const page = await getAllUsers(filters, nextCursor);
      if (shownPage.current !== requestedFrom) return;
      setExtra((current) => ({ users: [...(current?.users ?? []), ...page.users], nextCursor: page.nextCursor }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : ERROR_MESSAGES.loadUsers);
    } finally {
      setLoadingMore(false);
    }
  }

  function handleChanged(message: string) {
    setNotice(message);
    firstPage.reload();
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <h1>Usuarios</h1>
          <p>Busca, da de alta y administra a los usuarios de todas las congregaciones.</p>
        </div>
        <Button type="button" disabled={!congregations.data?.length} onClick={() => setCreating(true)}>Nuevo usuario</Button>
      </div>

      {notice ? <div className="notice success" role="status">{notice}</div> : null}

      <div className="filter-bar">
        <Input id="user-search" type="search" label="Buscar" placeholder="Inicio del nombre o del correo"
          value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        <Select id="user-congregation" label="Congregación" {...filterBy('congregationId')}
          options={[{ label: 'Todas', value: '' }, ...(congregations.data ?? []).map(({ id, name }) => ({ label: name, value: id }))]} />
        <Select id="user-status" label="Estado" {...filterBy('status')}
          options={[{ label: 'Todos', value: '' }, { label: 'Activos', value: 'active' }, { label: 'Inactivos', value: 'inactive' }]} />
        <Select id="user-role" label="Rol" {...filterBy('role')}
          options={[
            { label: 'Todos', value: '' }, { label: 'Administradores', value: 'admin' },
            { label: 'Supervisores', value: 'supervisor' }, { label: 'Usuarios', value: 'user' },
          ]} />
        {hasFilters ? (
          <Button type="button" variant="secondary" onClick={() => { setSearchText(''); setFilters(NO_FILTERS); }}>Limpiar</Button>
        ) : null}
      </div>

      {firstPage.error || congregations.error || error ? (
        <ErrorState message={firstPage.error || congregations.error || error} onRetry={() => { firstPage.reload(); congregations.reload(); }} />
      ) : null}

      {firstPage.data ? (
        <div aria-busy={firstPage.loading}>
          <UserManagementTable users={users} congregationNames={names} onChanged={handleChanged} />
        </div>
      ) : firstPage.loading ? <LoadingState label="Cargando usuarios..." /> : null}

      {firstPage.data?.truncated ? (
        <p className="form-note">Hay más resultados. Escribe más letras o elige una congregación para verlos.</p>
      ) : null}

      {nextCursor ? (
        <div className="actions-center">
          <Button type="button" variant="secondary" disabled={loadingMore} onClick={() => void loadMore()}>
            {loadingMore ? 'Cargando…' : 'Cargar más'}
          </Button>
        </div>
      ) : null}

      {creating ? (
        <CreateUserModal
          congregations={(congregations.data ?? []).map(({ id, name }) => ({ id, name }))}
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setCreating(false);
            setCredentials(created);
            firstPage.reload();
          }}
        />
      ) : null}
      <CredentialsModal title="Usuario creado" credentials={credentials} onClose={() => setCredentials(null)} />
    </section>
  );
}
