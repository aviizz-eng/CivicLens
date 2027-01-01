import { z } from 'zod';
import { REPORT_CATEGORIES, REPORT_SEVERITIES } from './reportValidators.js';

export const aiAnalysisSchema = z.object({
  category: z.enum(REPORT_CATEGORIES).catch('Other'),
  suggested_title: z
    .string()
    .trim()
    .min(3)
    .max(140)
    .catch('Civic infrastructure issue'),
  brief_description: z
    .string()
    .trim()
    .min(10)
    .max(600),
  severity: z.enum(REPORT_SEVERITIES).catch('Medium'),
  confidence: z.coerce
    .number()
    .min(0)
    .max(1)
    .catch(0.5),
  recommended_action: z
    .string()
    .trim()
    .min(5)
    .max(400)
    .catch('Inspect the site and assign an appropriate civic maintenance crew.'),
});

export const generateComplaintSchema = z.object({
  language: z.enum(['English', 'Hindi', 'Marathi', 'Bengali', 'Tamil', 'Telugu']).default('English'),
  title: z
    .string()
    .trim()
    .min(3, 'Provide at least a short title before generating a complaint.')
    .max(140),
  category: z.enum(REPORT_CATEGORIES),
  severity: z.enum(REPORT_SEVERITIES).default('Medium'),
  description: z
    .string()
    .trim()
    .min(10, 'Provide at least 10 characters of description first.')
    .max(2000),
  location_label: z
    .string()
    .trim()
    .max(180)
    .optional()
    .default(''),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  recommended_action: z.string().trim().max(400).optional().default(''),
});
