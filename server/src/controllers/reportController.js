import { getAdminIndex } from '../services/adminService.js';
import { z } from 'zod';
import sharp from 'sharp';
import { ISSUE_PHOTOS_BUCKET } from '../services/storageService.js';
import { supabaseAdmin } from '../config/supabase.js';
import {
  createCitizenReport,
  listCitizenReports,
  listPublicMapReports,
  trackReportByReferenceCode,
} from '../services/reportService.js';
import {
  createReportSchema,
  REPORT_CATEGORIES,
} from '../validators/reportValidators.js';
import { VALID_REPORT_STATUSES } from '../validators/adminValidators.js';

/**
 * Creates a new civic issue report with a validated photo upload.
 */
export async function createReport(req, res, next) {
  try {
    const parsedPayload = createReportSchema.parse(req.body);
    const report = await createCitizenReport({
      userId: req.user.id,
      accessToken: req.accessToken,
      payload: parsedPayload,
      fileBuffer: req.file.buffer,
      detectedImage: req.detectedImage,
    });

    return res.status(201).json({ report });
  } catch (error) {
    return next(error);
  }
}

/**
 * Fetches reports belonging to the currently authenticated citizen.
 * Uses the user-scoped Supabase client so PostgreSQL RLS policies apply.
 */
export async function listMyReports(req, res, next) {
  try {
    const reports = await listCitizenReports({
      userId: req.user.id,
      accessToken: req.accessToken,
    });

    return res.json({
      reports,
      total: reports.length,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Lists public non-PII report coordinates for the interactive Leaflet map.
 */
export async function getMapReports(req, res, next) {
  try {
    const rawCategory = req.query.category;
    const rawStatus = req.query.status;

    const category =
      rawCategory && rawCategory !== 'All' && REPORT_CATEGORIES.includes(rawCategory)
        ? rawCategory
        : 'All';
    const status =
      rawStatus && rawStatus !== 'All' && [...VALID_REPORT_STATUSES, 'Awaiting Confirmation'].includes(rawStatus)
        ? rawStatus
        : 'All';

    const result = await listPublicMapReports({ category, status });
    return res.json({
      configured: result.configured,
      reports: result.reports,
      total: result.reports.length,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Looks up a report's public tracking status & history by reference code (e.g., CL-20261222-A1B2C3).
 */
export async function trackReport(req, res, next) {
  try {
    const code = req.params.referenceCode?.trim();
    if (!code || !/^[A-Z0-9-]{4,40}$/i.test(code)) {
      return res.status(400).json({
        error: {
          code: 'INVALID_REFERENCE_CODE',
          message: 'Please provide a valid report reference ID (letters, numbers, and hyphens only).',
        },
      });
    }

    const report = await trackReportByReferenceCode(code);
    if (!report) {
      return res.status(404).json({
        error: {
          code: 'REPORT_NOT_FOUND',
          message: `No report found with reference ID "${code.toUpperCase()}".`,
        },
      });
    }

    return res.json({ report });
  } catch (error) {
    return next(error);
  }
}

/**
 * Admin-only overview endpoint used to verify RBAC enforcement
 * and return real aggregate counts from the database.
 */
export async function getAdminOverview(_req, res, next) {
  try {
    if (!supabaseAdmin) {
      return res.status(503).json({
        error: {
          code: 'SUPABASE_NOT_CONFIGURED',
          message: 'Supabase is not configured on the server.',
        },
      });
    }

    const rows = await getAdminIndex();
    const byStatus = rows.reduce((acc, row) => {
      acc[row.status] = (acc[row.status] || 0) + 1;
      return acc;
    }, {});

    return res.json({
      totalReports: rows.length,
      byStatus,
      verifiedRole: 'admin',
    });
  } catch (error) {
    return next(error);
  }
}

export async function getReportPhoto(req, res, next) {
  try {
    const { id, kind } = z.object({
      id: z.string().uuid(), kind: z.enum(['before', 'after']),
    }).parse(req.params);
    const { data: row, error } = await supabaseAdmin.from('reports')
      .select('user_id,image_path,resolution_image_path').eq('id', id).maybeSingle();
    if (error) throw error;
    const path = kind === 'before' ? row?.image_path : row?.resolution_image_path;
    if (!path || !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path) ||
        (kind === 'before' && !path.startsWith(row.user_id + '/'))) {
      return res.sendStatus(404);
    }
    const result = await supabaseAdmin.storage.from(ISSUE_PHOTOS_BUCKET).download(path);
    if (result.error) return res.sendStatus(404);
    // Re-encode on the server so legacy photos cannot publish GPS or device metadata.
    const preview = await sharp(Buffer.from(await result.data.arrayBuffer()))
      .rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
    res.set('Cross-Origin-Resource-Policy', 'cross-origin')
      .set('Cache-Control', kind === 'after' ? 'no-store' : 'public, max-age=60').type('image/webp').send(preview);
  } catch (error) {
    next(error);
  }
}

export async function getTransparency(req, res, next) {
  try {
    const days = Number(z.enum(['7', '30', '90', '0']).default('30').parse(req.query.days));
    if (!supabaseAdmin) return res.status(503).json({ error: { message: 'Report data unavailable.' } });
    const { data, error } = await supabaseAdmin.rpc('transparency_counts', { p_days: days });
    if (error) throw error;
    res.set('Cache-Control', 'no-store').json({ days, asOf: new Date().toISOString(), rows: data });
  } catch (error) {
    next(error);
  }
}
