import { useEffect, useState } from 'react';
import { ERROR_MESSAGES } from '../../constants/messages';
import { getCongregations } from '../../services/congregations.service';
import type { AnnouncementScope } from '../../types/announcement.types';
import { Select } from '../ui/Select';

interface AnnouncementAudienceFieldProps {
  scope: AnnouncementScope;
  congregationIds: string[];
  onScopeChange: (scope: AnnouncementScope) => void;
  onCongregationIdsChange: (ids: string[]) => void;
}

interface CongregationOption {
  id: string;
  name: string;
}

export function AnnouncementAudienceField({
  scope,
  congregationIds,
  onScopeChange,
  onCongregationIdsChange,
}: AnnouncementAudienceFieldProps) {
  const [congregations, setCongregations] = useState<CongregationOption[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const needsCongregations = scope === 'congregation';

  useEffect(() => {
    if (!needsCongregations) return;

    let cancelled = false;
    getCongregations()
      .then((items) => {
        if (cancelled) return;
        setCongregations(items.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es')));
        setLoadError('');
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : ERROR_MESSAGES.loadCongregations);
      });

    return () => {
      cancelled = true;
    };
  }, [needsCongregations]);

  // Una congregación borrada sigue en el aviso: se muestra para poder quitarla.
  const missing = congregationIds
    .filter((id) => !congregations?.some((c) => c.id === id))
    .map((id) => ({ id, name: `No encontrada (${id})` }));

  function toggle(id: string, checked: boolean) {
    onCongregationIdsChange(checked ? [...congregationIds, id] : congregationIds.filter((current) => current !== id));
  }

  return (
    <>
      <Select
        id="ann-scope"
        label="Alcance *"
        value={scope}
        onChange={(e) => onScopeChange(e.target.value as AnnouncementScope)}
        options={[
          { label: 'Todas las congregaciones', value: 'global' },
          { label: 'Congregaciones específicas', value: 'congregation' },
        ]}
      />

      {needsCongregations && loadError && <p className="form-error">{loadError}</p>}
      {needsCongregations && !loadError && !congregations && (
        <p className="text-muted-sm">Cargando congregaciones...</p>
      )}
      {needsCongregations && congregations && (
        <div className="checkbox-group announcement-congregations" role="group" aria-label="Congregaciones">
          {[...congregations, ...missing].map(({ id, name }) => (
            <label key={id} className="checkbox-label">
              <input
                type="checkbox"
                checked={congregationIds.includes(id)}
                onChange={(e) => toggle(id, e.target.checked)}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
