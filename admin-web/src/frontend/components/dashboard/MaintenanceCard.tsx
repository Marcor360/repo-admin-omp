import { useEffect, useRef, useState } from 'react';
import { ERROR_MESSAGES } from '../../constants/messages';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { getMaintenanceStatus, setMaintenanceMode, type MaintenanceStatus } from '../../services/system.service';
import { Button } from '../ui/Button';

// ─── Utilidades de tiempo ──────────────────────────────────────────────────────

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
}

function formatDateTime(raw?: string | number) {
  if (!raw) return '';
  try {
    const date =
      typeof raw === 'object'
        ? new Date((raw as any)._seconds * 1000)
        : new Date(raw);
    return date.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(raw);
  }
}

// ─── Componente ───────────────────────────────────────────────────────────────

export function MaintenanceCard() {
  const [maintenance, setMaintenance] = useState<MaintenanceStatus>({ active: false });
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState('');
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [showMaintenanceConfirm, setShowMaintenanceConfirm] = useState(false);

  // Cuenta regresiva
  const [timeLeft, setTimeLeft] = useState(0);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function loadMaintenance() {
    try {
      setMaintenance(await getMaintenanceStatus());
      setMaintenanceError('');
    } catch (error) {
      setMaintenanceError(error instanceof Error ? error.message : ERROR_MESSAGES.loadMaintenance);
    }
  }

  useEffect(() => {
    void loadMaintenance();
  }, []);

  // ── Cuenta regresiva ────────────────────────────────────────────────────────
  useEffect(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);

    if (!maintenance.active || !maintenance.expiresAt) {
      setTimeLeft(0);
      return;
    }

    function tick() {
      const remaining = (maintenance.expiresAt ?? 0) - Date.now();
      if (remaining <= 0) {
        setTimeLeft(0);
        if (countdownRef.current) clearInterval(countdownRef.current);
        // El tiempo venció: recargar para que el UI refleje el estado real
        void loadMaintenance();
      } else {
        setTimeLeft(remaining);
      }
    }

    tick();
    countdownRef.current = setInterval(tick, 1000);
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [maintenance.active, maintenance.expiresAt]);

  // ── Toggle mantenimiento ────────────────────────────────────────────────────
  async function handleToggleMaintenance() {
    setMaintenanceLoading(true);
    setMaintenanceError('');
    setMaintenanceNotice('');
    setShowMaintenanceConfirm(false);

    try {
      const result = await setMaintenanceMode(!maintenance.active);
      setMaintenanceNotice(result.message);
      setMaintenance(await getMaintenanceStatus());
    } catch (err: any) {
      setMaintenanceError(err.message || ERROR_MESSAGES.updateMaintenance);
    } finally {
      setMaintenanceLoading(false);
    }
  }

  useEscapeKey(() => setShowMaintenanceConfirm(false), showMaintenanceConfirm);

  const maxHours = maintenance.maxHours ?? 5;
  const isExpired = maintenance.active && timeLeft === 0 && (maintenance.expiresAt ?? 0) < Date.now();

  return (
    <>
      <div className={`maintenance-card${maintenance.active ? ' active' : ''}`}>
        <div className="maintenance-card-left">
          <div className="maintenance-card-icon">
            {maintenance.active ? '🔧' : '✅'}
          </div>

          <div className="maintenance-card-info">
            <h2 className="maintenance-card-title">Mantenimiento del Sistema</h2>

            {maintenance.active ? (
              <>
                <p className="maintenance-card-desc">
                  Activado el {formatDateTime(maintenance.activatedAt)}
                </p>

                {/* Cuenta regresiva */}
                <div className="maintenance-countdown-row">
                  <span className="maintenance-countdown-label">
                    ⏱ Se desactivará automáticamente en:
                  </span>
                  <span className={`maintenance-countdown${timeLeft < 3600_000 ? ' urgent' : ''}`}>
                    {isExpired ? 'Finalizando...' : formatCountdown(timeLeft)}
                  </span>
                  <span className="maintenance-countdown-max">
                    (máx. {maxHours} h)
                  </span>
                </div>
              </>
            ) : (
              <p className="maintenance-card-desc">
                Todas las congregaciones están operando normalmente.
              </p>
            )}

            {maintenanceNotice && (
              <p className="maintenance-notice">{maintenanceNotice}</p>
            )}
            {maintenanceError && (
              <p className="maintenance-error">{maintenanceError}</p>
            )}
          </div>
        </div>

        <div className="maintenance-card-right">
          <div className={`maintenance-badge${maintenance.active ? ' on' : ' off'}`}>
            {maintenance.active ? 'ACTIVO' : 'INACTIVO'}
          </div>
          <button
            type="button"
            className={`maintenance-toggle-btn${maintenance.active ? ' deactivate' : ' activate'}`}
            onClick={() => setShowMaintenanceConfirm(true)}
            disabled={maintenanceLoading}
          >
            {maintenanceLoading
              ? (maintenance.active ? 'Desactivando...' : 'Activando...')
              : (maintenance.active ? '🔓 Desactivar mantenimiento' : '🔒 Activar mantenimiento')}
          </button>
        </div>
      </div>

      {/* Overlay de confirmación */}
      {showMaintenanceConfirm && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowMaintenanceConfirm(false)}
        >
          <div
            className="maintenance-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar mantenimiento del sistema"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className={`maintenance-confirm-header${maintenance.active ? '' : ' warn'}`}>
              <span>{maintenance.active ? '🔓' : '🔒'}</span>
              <div>
                <h2>
                  {maintenance.active
                    ? 'Desactivar mantenimiento'
                    : '¿Activar mantenimiento del sistema?'}
                </h2>
                <p>
                  {maintenance.active
                    ? 'Las congregaciones recuperarán el acceso a OMP.'
                    : `TODAS las congregaciones perderán el acceso a OMP hasta por ${maxHours} horas. Al vencer el tiempo, lo recuperarán automáticamente.`}
                </p>
              </div>
            </div>
            <div className="maintenance-confirm-footer">
              <Button type="button" variant="secondary" onClick={() => setShowMaintenanceConfirm(false)}>
                Cancelar
              </Button>
              <Button type="button" variant={maintenance.active ? 'primary' : 'danger'} onClick={handleToggleMaintenance}>
                {maintenance.active ? 'Sí, desactivar' : `Sí, activar (máx. ${maxHours} h)`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
