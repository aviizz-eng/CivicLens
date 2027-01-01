import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name cannot exceed 100 characters.'),
    neighborhood: z
      .string()
      .trim()
      .max(120, 'Neighborhood or ward cannot exceed 120 characters.')
      .optional()
      .default(''),
  })
  .strict();
