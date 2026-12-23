import { z } from 'zod';

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((value) => value || undefined);

const personFields = {
  firstName: z.string().trim().min(1, 'El nombre es requerido.').max(60),
  middleName: optionalText(60),
  lastName: z.string().trim().min(1, 'El apellido paterno es requerido.').max(60),
  secondLastName: optionalText(60),
  phone: optionalText(30),
  gender: z.enum(['masculino', 'femenino']).optional(),
};

/** Firestore rechaza `undefined`, así que los campos vacíos se omiten. */
const omitEmpty = <T extends object>(user: T) =>
  Object.fromEntries(Object.entries(user).filter(([, value]) => value !== undefined)) as T;

export const newUserSchema = z.object({ ...personFields, role: z.enum(['admin', 'supervisor', 'user']) }).transform(omitEmpty);

/** Primera cuenta de una congregación: siempre es administrador. */
export const coordinatorSchema = z.object(personFields, 'Faltan los datos del coordinador.').transform(omitEmpty);

export type NewUser = z.infer<typeof newUserSchema>;

export const globalUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional().transform((value) => value || undefined),
  congregationId: z.string().trim().min(1).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  role: z.enum(['admin', 'supervisor', 'user']).optional(),
  cursor: z.string().trim().min(1).optional(),
});

export type GlobalUsersQuery = z.infer<typeof globalUsersQuerySchema>;
