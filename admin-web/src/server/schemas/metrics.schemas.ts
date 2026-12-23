import { z } from 'zod';
import { USAGE_RANGES } from '../../shared/contracts/metrics';

export const usageQuerySchema = z.object({
  days: z.coerce.number().pipe(z.union(USAGE_RANGES.map((days) => z.literal(days)))).optional().default(30),
});

export const globalActivityQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
});
