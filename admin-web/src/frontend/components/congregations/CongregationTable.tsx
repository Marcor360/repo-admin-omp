import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import type { CongregationUsage } from '../../../shared/contracts/metrics';
import type { CongregationWithStats } from '../../types/congregation.types';
import { PLAN_COLORS, PLAN_LABELS, PLAN_USER_LIMITS, planDisplayLabel } from '../../types/congregation.types';
import { formatRelative } from '../../utils/formatMetrics';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { CongregationStatusBadge } from './CongregationStatusBadge';

interface CongregationTableProps {
  congregations: CongregationWithStats[];
  /** Uso por congregación; `null` mientras carga. */
  usage: Map<string, CongregationUsage> | null;
  onManage: (congregation: CongregationWithStats) => void;
}

export function CongregationTable({ congregations, usage, onManage }: CongregationTableProps) {
  if (congregations.length === 0) {
    return <EmptyState title="No hay congregaciones" description="Crea la primera congregación para empezar." />;
  }

  return (
    <div className="table-wrap">
      <table className="responsive-table">
        <thead>
          <tr>
            <th>Congregación</th>
            <th>Ubicación</th>
            <th>Estado</th>
            <th>Plan</th>
            <th>Usuarios</th>
            <th>Última sesión</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {congregations.map((congregation) => {
            const { id, name, domain, planKey, activeUsersCount, inactiveUsersCount } = congregation;
            return (
              <tr key={id}>
                <td data-label="Congregación">
                  <div className="cell-stack">
                    <Link className="table-link" to={`/congregations/${id}`}><strong>{name}</strong></Link>
                    <small>{domain ? `@${domain}` : 'Sin dominio'}</small>
                  </div>
                </td>
                <td data-label="Ubicación">{[congregation.city, congregation.state, congregation.country].filter(Boolean).join(', ') || 'Sin ubicación'}</td>
                <td data-label="Estado"><CongregationStatusBadge isActive={congregation.isActive} /></td>
                <td data-label="Plan">
                  <span
                    className="plan-badge"
                    title={planDisplayLabel(planKey)}
                    style={{ '--plan-color': PLAN_COLORS[planKey] } as CSSProperties}
                  >
                    {PLAN_LABELS[planKey]}
                  </span>
                </td>
                <td data-label="Usuarios">
                  <div className="cell-stack">
                    <span>{activeUsersCount} de {PLAN_USER_LIMITS[planKey]}</span>
                    {inactiveUsersCount > 0 ? <small>Inactivos: {inactiveUsersCount}</small> : null}
                  </div>
                </td>
                <td data-label="Última sesión">{usage ? formatRelative(usage.get(id)?.lastActivityAt ?? null) : '…'}</td>
                <td data-label="Acciones">
                  <div className="row-actions">
                    <Link className="link-button" to={`/congregations/${id}`}>Ver</Link>
                    <Button type="button" variant="secondary" aria-label={`Administrar ${name}`} onClick={() => onManage(congregation)}>
                      Administrar
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
