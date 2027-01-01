import { z } from 'zod';

export const VALID_REPORT_STATUSES = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
];

export const updateReportStatusSchema = z.object({
  status: z.enum(VALID_REPORT_STATUSES, {
    errorMap: () => ({ message: 'Invalid status value.' }),
  }),
  note: z
    .string()
    .trim()
    .min(3, 'Please include a short reviewer note (at least 3 characters).')
    .max(500, 'Reviewer note cannot exceed 500 characters.'),
  duplicate_of_id: z.preprocess(
    value => value === '' ? null : value,
    z.string().uuid('duplicate_of_id must be a valid report UUID.').nullable().optional(),
  ),
});
