type Metadata = Record<string, unknown> | null;

const LIFECYCLE_ACTIONS: Record<string, string> = {
  active: 'Activó la congregación',
  paused: 'Pausó la congregación',
  blocked: 'Bloqueó la congregación',
  archived: 'Archivó la congregación',
};

const ACTIONS: Record<string, string> = {
  congregation_created: 'Creó la congregación',
  congregation_updated: 'Editó los datos',
  congregation_deleted: 'Eliminó la congregación',
  billing_updated: 'Cambió la facturación',
  leadership_change: 'Cambió coordinador o secretario',
  user_created: 'Dio de alta a un usuario',
  user_updated: 'Editó a un usuario',
  user_password_changed: 'Cambió una contraseña',
  user_deleted: 'Eliminó a un usuario',
  announcement_created: 'Publicó un aviso',
  announcement_updated: 'Editó un aviso',
  announcement_deleted: 'Eliminó un aviso',
  maintenance_on: 'Activó el mantenimiento',
  maintenance_off: 'Desactivó el mantenimiento',
};

export function describeAction(action: string, metadata: Metadata): string {
  if (action === 'lifecycle_change') return LIFECYCLE_ACTIONS[String(metadata?.to)] ?? 'Cambió el estado';
  return ACTIONS[action] ?? action;
}

/** Dato que distingue la acción: a quién afectó o por qué se hizo. */
export function describeDetail(metadata: Metadata): string {
  const detail = metadata?.email ?? metadata?.reason;
  return typeof detail === 'string' ? detail : '';
}
