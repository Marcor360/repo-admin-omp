import { z } from 'zod';

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((value) => value || undefined);

export const newUserSchema = z.object({
  firstName: z.string().trim().min(1, 'El nombre es requerido.').max(60),
  middleName: optionalText(60),
  lastName: z.string().trim().min(1, 'El apellido paterno es requerido.').max(60),
  secondLastName: optionalText(60),
  phone: optionalText(30),
  gender: z.enum(['masculino', 'femenino']).optional(),
  role: z.enum(['admin', 'supervisor', 'user']),
}).transform((user) => Object.fromEntries(
  Object.entries(user).filter(([, value]) => value !== undefined),
) as typeof user);

export type NewUser = z.infer<typeof newUserSchema>;

export const globalUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional().transform((value) => value || undefined),
  congregationId: z.string().trim().min(1).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  role: z.enum(['admin', 'supervisor', 'user']).optional(),
  cursor: z.string().trim().min(1).optional(),
});

export type GlobalUsersQuery = z.infer<typeof globalUsersQuerySchema>;
