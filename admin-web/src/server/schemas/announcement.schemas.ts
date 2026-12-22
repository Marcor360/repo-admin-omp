import { z } from 'zod';

/**
 * Alcance de un aviso. OMP descarta todo aviso sin `scope` válido
 * (`src/hooks/use-system-announcements.ts` en el principal), así que aquí es
 * obligatorio y nunca se asume "global" por omisión.
 */
export const announcementAudienceSchema = z.discriminatedUnion('scope', [
  z.object({ scope: z.literal('global') }).transform(({ scope }) => ({ scope, congregationIds: [] as string[] })),
  z.object({
    scope: z.literal('congregation'),
    congregationIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Elige al menos una congregación.')
      .transform((ids) => [...new Set(ids)]),
  }),
]);
