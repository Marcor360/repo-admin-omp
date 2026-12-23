import { z } from 'zod';

export const globalActivityQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
});
