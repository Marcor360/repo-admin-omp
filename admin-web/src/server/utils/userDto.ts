import type { DocumentSnapshot } from 'firebase-admin/firestore';

const FIELDS = [
  'uid', 'displayName', 'name', 'firstName', 'middleName', 'lastName', 'secondLastName', 'email', 'phone', 'gender',
  'congregationId', 'congregationDomain', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy',
] as const;

/** Campos del perfil que muestra el panel; el resto no sale del servidor. */
export function toUserDto(doc: DocumentSnapshot) {
  const data = doc.data() ?? {};
  return {
    id: doc.id,
    ...Object.fromEntries(FIELDS.map((field) => [field, data[field]])),
    role: data.role || 'Sin rol',
    isActive: data.isActive ?? true,
    isSystemUser: data.isSystemUser ?? false,
    protectedFromDeletion: data.protectedFromDeletion ?? false,
    isPrimaryAdmin: data.isPrimaryAdmin ?? false,
    isRootAdmin: data.isRootAdmin ?? false,
    systemProtected: data.systemProtected ?? false,
  };
}
