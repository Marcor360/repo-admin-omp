// Mismas marcas que functions/src/user-protection.ts en OMP: si se borra un
// perfil con alguna de ellas, OMP lo restaura sin su cuenta de acceso.
export const PROTECTION_FLAGS = [
  'protectedFromDeletion',
  'isSystemUser',
  'isPrimaryAdmin',
  'isRootAdmin',
  'systemProtected',
] as const;

export type ProtectionFlags = Partial<Record<(typeof PROTECTION_FLAGS)[number], boolean>>;

export const isProtectedUser = (user: ProtectionFlags): boolean =>
  PROTECTION_FLAGS.some((flag) => user[flag] === true);
