import { FieldValue, type DocumentData, type UpdateData } from 'firebase-admin/firestore';

/**
 * Coordinador y secretario viven en el perfil del usuario, igual que en OMP
 * (`functions/src/users/admin-handlers.ts`): de ahí salen los permisos, las
 * reglas de Firestore y el organigrama.
 */
export type LeadershipPosition = 'coordinador' | 'secretario';

/** UID por cargo; `null` lo deja vacante y un cargo ausente no se modifica. */
export type LeadershipChanges = Partial<Record<LeadershipPosition, string | null>>;

interface ServiceAssignment {
  position: string;
  department?: string;
  label: string;
}

export interface UserProfile {
  id: string;
  data: DocumentData;
}

export const LEADERSHIP_LABELS: Record<LeadershipPosition, string> = {
  coordinador: 'Coordinador',
  secretario: 'Secretario',
};

/** El cambio no procede; el mensaje se muestra a quien usa el panel. */
export class LeadershipConflict extends Error {}

const isLeadership = (position: string): position is LeadershipPosition => position in LEADERSHIP_LABELS;

const assignmentKey = ({ position, department }: ServiceAssignment) => `${position}:${department ?? ''}`;

/** Asignaciones del perfil, incluido el cargo único de los perfiles antiguos. */
export function getServiceAssignments(data: DocumentData): ServiceAssignment[] {
  const assignments: ServiceAssignment[] = Array.isArray(data.serviceAssignments) ? [...data.serviceAssignments] : [];
  const legacyPosition = data.servicePosition
    ?? Object.keys(LEADERSHIP_LABELS).find((position) => LEADERSHIP_LABELS[position as LeadershipPosition] === data.department);
  if (!legacyPosition) return assignments;

  const legacy: ServiceAssignment = {
    position: legacyPosition,
    label: data.department ?? legacyPosition,
    ...(data.serviceDepartment ? { department: data.serviceDepartment } : {}),
  };
  return assignments.some((item) => assignmentKey(item) === assignmentKey(legacy)) ? assignments : [...assignments, legacy];
}

/** Coordinador y secretario no pueden dejar de ser administradores mientras tengan el cargo. */
export function assertRoleAllowsLeadership(data: DocumentData, role: string): void {
  const position = getServiceAssignments(data).map((item) => item.position).find(isLeadership);
  if (position && role !== 'admin') {
    throw new LeadershipConflict(`${LEADERSHIP_LABELS[position]} requiere el rol admin. Asigna antes el cargo a otra persona.`);
  }
}

export function findLeader(users: UserProfile[], position: LeadershipPosition): UserProfile | undefined {
  return users.find(({ data }) => getServiceAssignments(data).some((item) => item.position === position));
}

function buildUserUpdate(assignments: ServiceAssignment[]): UpdateData<DocumentData> {
  const [primary] = assignments;
  const update: UpdateData<DocumentData> = {
    servicePosition: primary?.position ?? FieldValue.delete(),
    serviceDepartment: primary?.department ?? FieldValue.delete(),
    department: primary?.label ?? FieldValue.delete(),
    serviceAssignments: primary ? assignments : FieldValue.delete(),
    serviceAssignmentKeys: primary ? assignments.map(assignmentKey) : FieldValue.delete(),
  };
  if (!assignments.some(({ position }) => isLeadership(position))) return update;

  // OMP exige que coordinador y secretario sean administradores y ancianos.
  return {
    ...update,
    role: 'admin',
    permissions: FieldValue.delete(),
    'privileges.isElder': true,
    'privileges.isMinisterialServant': false,
    isElder: true,
    isMinisterialServant: false,
  };
}

/** Campos de un perfil nuevo que nace con el cargo, equivalentes a `buildUserUpdate`. */
export function newLeaderFields(position: LeadershipPosition): DocumentData {
  const assignment: ServiceAssignment = { position, label: LEADERSHIP_LABELS[position] };
  return {
    role: 'admin',
    servicePosition: position,
    department: assignment.label,
    serviceAssignments: [assignment],
    serviceAssignmentKeys: [assignmentKey(assignment)],
    privileges: { isElder: true, isMinisterialServant: false },
    isElder: true,
    isMinisterialServant: false,
  };
}

/**
 * Calcula qué perfiles cambian para que cada cargo quede en una sola persona.
 * Quien lo deja conserva su rol y sus demás funciones, como en OMP. Recibe
 * también a los inactivos: si conservaran el cargo, al reactivarlos habría dos.
 * Una cuenta del sistema que recibe un cargo pasa a ser la de una persona: sin
 * retirar la marca, OMP la oculta de las listas y no se le puede asignar nada.
 */
export function planLeadershipUpdates(
  users: UserProfile[],
  changes: LeadershipChanges,
): { id: string; update: UpdateData<DocumentData> }[] {
  const positions = (Object.keys(LEADERSHIP_LABELS) as LeadershipPosition[]).filter((position) => changes[position] !== undefined);

  for (const position of positions) {
    const uid = changes[position];
    if (uid && !users.some(({ id, data }) => id === uid && data.isActive === true)) {
      throw new LeadershipConflict(`${LEADERSHIP_LABELS[position]}: elige un usuario activo de esta congregación.`);
    }
  }

  return users.flatMap(({ id, data }) => {
    const current = getServiceAssignments(data);
    const gained = positions.filter((position) => changes[position] === id);
    const isHeld = (position: string) => current.some((item) => item.position === position);
    const isLost = (position: string) => positions.some((item) => item === position && changes[item] !== id);

    const leavesSystem = gained.length > 0 && data.isSystemUser === true;
    const hasChanges = leavesSystem
      || gained.some((position) => !isHeld(position) || data.role !== 'admin')
      || current.some(({ position }) => isLost(position));
    if (!hasChanges) return [];

    const next = [
      ...gained.map((position) => ({ position, label: LEADERSHIP_LABELS[position] })),
      ...current.filter(({ position }) => !isLost(position) && !gained.some((item) => item === position)),
    ];
    if (next.filter(({ position }) => isLeadership(position)).length > 1) {
      throw new LeadershipConflict('Una misma persona no puede ser coordinador y secretario a la vez.');
    }
    return [{ id, update: { ...buildUserUpdate(next), ...(leavesSystem ? { isSystemUser: false } : {}) } }];
  });
}
