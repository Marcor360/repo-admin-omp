import { CongregationActionsDrawer, type CongregationAction } from '../components/congregations/CongregationActionsDrawer';
import { CredentialsModal } from '../components/users/CredentialsModal';
import { useResource } from '../hooks/useResource';
import { getUsageMetrics } from '../services/metrics.service';
import { normalizeText } from '../utils/normalizeText';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { CongregationFormModal } from '../components/congregations/CongregationFormModal';
import { CongregationBillingModal } from '../components/congregations/CongregationBillingModal';
import { CongregationTable } from '../components/congregations/CongregationTable';
import { DeleteCongregationDialog } from '../components/congregations/DeleteCongregationDialog';
import { DeactivateReasonDialog } from '../components/congregations/DeactivateReasonDialog';
import type { DeactivationReason } from '../components/congregations/DeactivateReasonDialog';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { ERROR_MESSAGES } from '../constants/messages';
import {
  createCongregation,
  deleteCongregation,
  exportCongregationExcel,
  getCongregations,
  setCongregationActiveStatus,
  updateCongregation,
  updateCongregationBilling,
} from '../services/congregations.service';
import type { CreateCongregationResult } from '../services/congregations.service';
import type { Congregation, CongregationFormInput, CongregationWithStats } from '../types/congregation.types';

const loadUsage = () => getUsageMetrics(30);

export function CongregationsPage() {
  const { user } = useAuth();
  const [congregations, setCongregations] = useState<CongregationWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCongregation, setEditingCongregation] = useState<Congregation | null>(null);
  const [firstAdminCredentials, setFirstAdminCredentials] = useState<CreateCongregationResult['firstAdmin'] | null>(null);

  // Estados para desactivación con motivo
  const [deactivateTarget, setDeactivateTarget] = useState<CongregationWithStats | null>(null);
  // Estado para activación (ConfirmDialog simple)
  const [activateTarget, setActivateTarget] = useState<CongregationWithStats | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CongregationWithStats | null>(null);
  const [billingTarget, setBillingTarget] = useState<CongregationWithStats | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [managing, setManaging] = useState<CongregationWithStats | null>(null);
  const term = normalizeText(search);

  // El uso es un dato adicional: si falla, la lista sigue funcionando.
  const usage = useResource(loadUsage);
  const usageById = useMemo(
    () => usage.data && new Map(usage.data.congregations.map((item) => [item.id, item])),
    [usage.data],
  );

  const sortedCongregations = useMemo(
    () => congregations.filter((item) => (
      (status === 'all' || item.isActive === (status === 'active')) &&
      (!term || normalizeText([item.name, item.nameKey, item.domain].join(' ')).includes(term))
    )).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es')),
    [congregations, status, term],
  );

  async function loadCongregations() {
    setLoading(true);
    setError('');

    try {
      const baseCongregations = await getCongregations();
      setCongregations(baseCongregations as CongregationWithStats[]);
    } catch (err: any) {
      setError(err.message || ERROR_MESSAGES.loadCongregations);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCongregations();
  }, []);

  function openCreateModal() {
    setEditingCongregation(null);
    setIsFormOpen(true);
  }

  function openEditModal(congregation: Congregation) {
    setEditingCongregation(congregation);
    setIsFormOpen(true);
  }

  async function handleSubmit(input: CongregationFormInput) {
    if (!user) return;

    setSaving(true);
    setError('');
    setNotice('');

    try {
      if (editingCongregation) {
        await updateCongregation(editingCongregation.id, input);
        setNotice('Congregación actualizada correctamente.');
      } else {
        const result = await createCongregation(input);
        setFirstAdminCredentials(result.firstAdmin);
        setNotice('Congregación creada. Guarda las credenciales del administrador inicial.');
      }

      setIsFormOpen(false);
      await loadCongregations();
    } catch (err: any) {
      setError(err.message || ERROR_MESSAGES.saveCongregation);
    } finally {
      setSaving(false);
    }
  }

  // Llamado cuando se presiona "Activar" en la tabla
  function handleToggleStatusClick(congregation: CongregationWithStats) {
    if (congregation.isActive) {
      // Desactivar → abre el dialog de motivo
      setDeactivateTarget(congregation);
    } else {
      // Activar → ConfirmDialog simple
      setActivateTarget(congregation);
    }
  }

  // Confirmación de DESACTIVACIÓN con motivo
  async function handleDeactivate(reason: DeactivationReason) {
    if (!deactivateTarget || !user) return;

    setSaving(true);
    setError('');
    setNotice('');

    try {
      await setCongregationActiveStatus(deactivateTarget.id, false, reason);
      setNotice(`Congregación "${deactivateTarget.name}" desactivada. Motivo: ${reason}.`);
      setDeactivateTarget(null);
      await loadCongregations();
    } catch (err: any) {
      setError(err.message || ERROR_MESSAGES.deactivateCongregation);
    } finally {
      setSaving(false);
    }
  }

  // Confirmación de ACTIVACIÓN
  async function handleActivate() {
    if (!activateTarget || !user) return;

    setSaving(true);
    setError('');
    setNotice('');

    try {
      await setCongregationActiveStatus(activateTarget.id, true);
      setNotice(`Congregación "${activateTarget.name}" activada correctamente.`);
      setActivateTarget(null);
      await loadCongregations();
    } catch (err: any) {
      setError(err.message || ERROR_MESSAGES.activateCongregation);
    } finally {
      setSaving(false);
    }
  }

  async function handleExport(congregation: CongregationWithStats) {
    setError('');
    setNotice(`Preparando el Excel de "${congregation.name}"…`);
    try {
      await exportCongregationExcel(congregation.id, congregation.name);
      setNotice(`Excel de "${congregation.name}" descargado.`);
    } catch (err: any) {
      setNotice('');
      setError(err.message || ERROR_MESSAGES.exportData);
    }
  }

  async function handleDelete(confirmName: string) {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      await exportCongregationExcel(deleteTarget.id, deleteTarget.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : ERROR_MESSAGES.exportData);
      setDeleteTarget(null);
      setDeleting(false);
      return;
    }
    try {
      const result = await deleteCongregation(deleteTarget.id, confirmName);
      setDeleteTarget(null);
      setNotice(`Congregación "${result.congregationName}" eliminada. Se preparó el Excel de datos generales y usuarios. Usuarios eliminados: ${result.summary.users ?? 0}.`);
      await loadCongregations();
    } catch (err: any) {
      setError(err.message || ERROR_MESSAGES.deleteCongregation);
    } finally {
      setDeleting(false);
    }
  }

  function handleAction(action: CongregationAction, congregation: CongregationWithStats) {
    const handlers: Record<CongregationAction, (target: CongregationWithStats) => void> = {
      edit: openEditModal,
      billing: setBillingTarget,
      export: (target) => void handleExport(target),
      toggle: handleToggleStatusClick,
      delete: setDeleteTarget,
    };
    handlers[action](congregation);
  }

  async function handleSaveBilling(congregationId: string, payload: any) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateCongregationBilling(congregationId, payload);
      setNotice('Configuración de facturación actualizada.');
      setBillingTarget(null);
      await loadCongregations();
    } catch (err: any) {
      setError(err.message || ERROR_MESSAGES.updateBilling);
    } finally {
      setSaving(false);
    }
  }

  if (loading && congregations.length === 0) return <LoadingState label="Cargando congregaciones..." />;

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <h1>Congregaciones</h1>
          <p>Crea, visualiza y administra congregaciones.</p>
        </div>
        <Button type="button" onClick={openCreateModal}>
          Crear congregación
        </Button>
      </div>

      {notice ? <div className="notice success" role="status">{notice}</div> : null}
      {error ? <ErrorState message={error} onRetry={loadCongregations} /> : null}

      <CredentialsModal
        title="Congregación creada: cuenta del coordinador"
        credentials={firstAdminCredentials}
        onClose={() => setFirstAdminCredentials(null)}
      />

      <div className="filter-bar">
        <Input type="search" label="Buscar congregación" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Nombre, clave o dominio" />
        <Select label="Estado" value={status} onChange={(event) => setStatus(event.target.value)}
          options={[
            { label: 'Todas', value: 'all' }, { label: 'Activas', value: 'active' },
            { label: 'Inactivas', value: 'inactive' },
          ]} />
        <span className="filter-count" role="status">{sortedCongregations.length} de {congregations.length}</span>
        <Button type="button" variant="secondary" disabled={loading} onClick={() => void loadCongregations()}>
          {loading ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </div>

      {congregations.length > 0 && sortedCongregations.length === 0 ? (
        <div className="notice" role="status">
          <p>No hay congregaciones que coincidan con la búsqueda.</p>
          <Button type="button" onClick={() => { setSearch(''); setStatus('all'); }}>Limpiar filtros</Button>
        </div>
      ) : <CongregationTable congregations={sortedCongregations} usage={usageById} onManage={setManaging} />}

      <CongregationActionsDrawer congregation={managing} onClose={() => setManaging(null)} onAction={handleAction} />

      <CongregationFormModal
        isOpen={isFormOpen}
        congregation={editingCongregation}
        loading={saving}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleSubmit}
      />

      <CongregationBillingModal
        isOpen={Boolean(billingTarget)}
        congregation={billingTarget}
        saving={saving}
        error={error}
        onClose={() => setBillingTarget(null)}
        onSave={handleSaveBilling}
      />

      {/* Dialog de DESACTIVACIÓN con motivo */}
      <DeactivateReasonDialog
        isOpen={Boolean(deactivateTarget)}
        congregationName={deactivateTarget?.name ?? ''}
        loading={saving}
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivateTarget(null)}
      />

      {/* Dialog de ACTIVACIÓN simple */}
      <ConfirmDialog
        isOpen={Boolean(activateTarget)}
        title="Activar congregación"
        description={`La congregación "${activateTarget?.name}" volverá a estar activa y sus usuarios podrán acceder.`}
        confirmLabel="Activar"
        danger={false}
        loading={saving}
        onConfirm={handleActivate}
        onCancel={() => setActivateTarget(null)}
      />

      {deleteTarget ? (
        <DeleteCongregationDialog
          congregation={deleteTarget}
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </section>
  );
}
