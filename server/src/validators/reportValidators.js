import { z } from 'zod';

export const REPORT_CATEGORIES = [
  'Pothole',
  'Garbage Accumulation',
  'Damaged Road',
  'Overflowing Drain',
  'Broken Streetlight',
  'Water Leakage',
  'Other',
];

export const REPORT_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

const optionalBooleanFromForm = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0', ''])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === '1');

const optionalConfidence = z
  .union([z.number(), z.string()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null || val === '') return null;
    const num = Number(val);
    if (Number.isNaN(num)) return null;
    return Math.min(1, Math.max(0, num));
  });

export const createReportSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters.')
    .max(140, 'Title cannot exceed 140 characters.'),
  category: z.enum(REPORT_CATEGORIES, {
    errorMap: () => ({ message: 'Please select a valid civic issue category.' }),
  }),
  severity: z
    .enum(REPORT_SEVERITIES, {
      errorMap: () => ({ message: 'Please select a valid severity level.' }),
    })
    .default('Medium'),
  description: z
    .string()
    .trim()
    .min(15, 'Please provide at least 15 characters describing the issue.')
    .max(2000, 'Description cannot exceed 2000 characters.'),
  location_label: z
    .string()
    .trim()
    .min(3, 'Please provide a brief street, landmark, or area label.')
    .max(180, 'Location label cannot exceed 180 characters.'),
  latitude: z.coerce
    .number({ invalid_type_error: 'Latitude must be a valid coordinate.' })
    .min(-90, 'Latitude must be between -90 and 90.')
    .max(90, 'Latitude must be between -90 and 90.'),
  longitude: z.coerce
    .number({ invalid_type_error: 'Longitude must be a valid coordinate.' })
    .min(-180, 'Longitude must be between -180 and 180.')
    .max(180, 'Longitude must be between -180 and 180.'),
  ai_assisted: optionalBooleanFromForm,
  ai_confidence: optionalConfidence,
  ai_suggested_category: z.string().trim().max(80).optional().default(''),
  ai_recommended_action: z.string().trim().max(400).optional().default(''),
  complaint_text: z.string().trim().max(4000).optional().default(''),
});
