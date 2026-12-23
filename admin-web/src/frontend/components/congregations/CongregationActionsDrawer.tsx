import type { CongregationWithStats } from '../../types/congregation.types';
import { Button } from '../ui/Button';
import { Drawer } from '../ui/Drawer';

export type CongregationAction = 'edit' | 'billing' | 'export' | 'toggle' | 'delete';

interface CongregationActionsDrawerProps {
  congregation: CongregationWithStats | null;
  onClose: () => void;
  onAction: (action: CongregationAction, congregation: CongregationWithStats) => void;
}

export function CongregationActionsDrawer({ congregation, onClose, onAction }: CongregationActionsDrawerProps) {
  if (!congregation) return null;

  const { isActive } = congregation;
  const actions: { id: CongregationAction; label: string; description: string; danger?: boolean }[] = [
    { id: 'edit', label: 'Editar datos', description: 'Nombre, ubicación, circuito y plan.' },
    { id: 'billing', label: 'Facturación', description: 'Cobro por Stripe, exención o sin cobro.' },
    { id: 'export', label: 'Descargar Excel', description: 'Datos generales y lista de usuarios.' },
    isActive
      ? { id: 'toggle', label: 'Desactivar', description: 'Sus usuarios dejan de poder entrar. Se puede revertir.', danger: true }
      : { id: 'toggle', label: 'Activar', description: 'Sus usuarios vuelven a poder entrar.' },
    { id: 'delete', label: 'Eliminar', description: 'Borra la congregación, sus usuarios y sus datos para siempre.', danger: true },
  ];

  return (
    <Drawer isOpen onClose={onClose} title={congregation.name}>
      <ul className="action-list">
        {actions.map(({ id, label, description, danger }) => (
          <li key={id}>
            <div>
              <strong>{label}</strong>
              <small>{description}</small>
            </div>
            <Button type="button" variant={danger ? 'danger' : 'secondary'} onClick={() => { onClose(); onAction(id, congregation); }}>
              {label.split(' ')[0]}
            </Button>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
