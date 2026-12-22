import { useEffect, useState } from 'react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { ERROR_MESSAGES } from '../../constants/messages';
import { getCongregationStripeIds } from '../../services/congregations.service';
import type { BillingPlanKey, Congregation, StripeIds } from '../../types/congregation.types';
import { BILLING_PLANS, planDisplayLabel } from '../../types/congregation.types';
import { BILLING_MODES, resolveBillingMode, type BillingMode } from '../../../shared/contracts/billingMode';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';

const BILLING_MODE_LABELS: Record<BillingMode, string> = {
  paid: 'Con cobro automático (Stripe)',
  free: 'Exenta (gratis o pago fuera de Stripe)',
  disabled: 'Facturación desactivada',
};

interface CongregationBillingModalProps {
  congregation: Congregation | null;
  isOpen: boolean;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (congregationId: string, payload: any) => Promise<void>;
}

export function CongregationBillingModal({
  congregation,
  isOpen,
  saving,
  error,
  onClose,
  onSave,
}: CongregationBillingModalProps) {
  const [billingMode, setBillingMode] = useState<BillingMode>('disabled');
  const [status, setStatus] = useState('none');
  const [planKey, setPlanKey] = useState<BillingPlanKey>('omp_80');
  const [exemptReason, setExemptReason] = useState('');
  const [exemptUntil, setExemptUntil] = useState('');
  
  const [stripeIds, setStripeIds] = useState<StripeIds | null>(null);
  const [stripeError, setStripeError] = useState(false);

  useEffect(() => {
    if (congregation && isOpen) {
      const b = congregation.billing;
      setBillingMode(resolveBillingMode(b?.billingMode));
      setStatus(b?.status || 'none');
      setPlanKey(b?.planKey || 'omp_80');
      setExemptReason(b?.exemptReason || '');
      
      if (b?.exemptUntil && (b.exemptUntil as any).toDate) {
        setExemptUntil((b.exemptUntil as any).toDate().toISOString().slice(0, 10));
      } else if (b?.exemptUntil) {
        setExemptUntil(new Date(b.exemptUntil as unknown as string).toISOString().slice(0, 10));
      } else {
        setExemptUntil('');
      }
    }
  }, [congregation, isOpen]);

  useEffect(() => {
    if (!congregation || !isOpen) return;
    let current = true;
    setStripeIds(null);
    setStripeError(false);
    getCongregationStripeIds(congregation.id)
      .then((ids) => { if (current) setStripeIds(ids); })
      .catch(() => { if (current) setStripeError(true); });
    return () => { current = false; };
  }, [congregation, isOpen]);

  useEscapeKey(onClose, isOpen);

  if (!isOpen || !congregation) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onSave(congregation!.id, {
      billingMode,
      status,
      planKey,
      exemptReason,
      exemptUntil: exemptUntil ? new Date(exemptUntil).toISOString() : null,
    });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal modal--md"
        role="dialog"
        aria-modal="true"
        aria-label="Configuración de Facturación"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>💳 Facturación: {congregation.name}</h2>
          <Button variant="ghost" type="button" onClick={onClose} aria-label="Cerrar">
            ×
          </Button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="modal-body modal-body--scroll">
            <div className="form-grid">
              <Select
                id="billingMode"
                label="Modo de Facturación *"
                value={billingMode}
                onChange={(e) => setBillingMode(e.target.value as BillingMode)}
                options={BILLING_MODES.map((mode) => ({ label: BILLING_MODE_LABELS[mode], value: mode }))}
              />

              <Select
                id="status"
                label="Estado de cuenta"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={[
                  { label: 'Ninguno / No aplica', value: 'none' },
                  { label: 'Activo', value: 'active' },
                  { label: 'En prueba (Trial)', value: 'trialing' },
                  { label: 'Atrasado (Past Due)', value: 'past_due' },
                  { label: 'No pagado (Unpaid)', value: 'unpaid' },
                  { label: 'Cancelado', value: 'canceled' },
                ]}
              />

              <Select
                id="plan"
                label="Plan asignado"
                value={planKey}
                onChange={(e) => setPlanKey(e.target.value as BillingPlanKey)}
                options={BILLING_PLANS.map((key) => ({ label: planDisplayLabel(key), value: key }))}
              />

              {billingMode === 'free' && (
                <>
                  <Input
                    id="exemptReason"
                    label="Motivo de la exención / Notas"
                    value={exemptReason}
                    onChange={(e) => setExemptReason(e.target.value)}
                    placeholder="Ej. Promoción especial, pago por transferencia..."
                  />
                  <Input
                    id="exemptUntil"
                    label="Válido hasta (opcional)"
                    type="date"
                    value={exemptUntil}
                    onChange={(e) => setExemptUntil(e.target.value)}
                  />
                </>
              )}
            </div>

            <div className="readonly-panel">
              <h4>Datos de Stripe (Solo lectura)</h4>
              {stripeError && <p className="form-error">{ERROR_MESSAGES.loadStripeIds}</p>}
              {!stripeError && !stripeIds && <p>Cargando...</p>}
              {stripeIds && (
                <>
                  <p><strong>Customer ID:</strong> {stripeIds.customerId ?? 'No asignado'}</p>
                  <p><strong>Subscription ID:</strong> {stripeIds.subscriptionId ?? 'No asignado'}</p>
                </>
              )}
            </div>

            {error && <p className="form-error">{error}</p>}
          </div>

          <div className="modal-footer">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar facturación'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
