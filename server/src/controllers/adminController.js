import { z } from 'zod';
import {
  computeAdminAnalytics, getAdminIndex, loadAdminPage, updateReportStatusAsAdmin,
} from '../services/adminService.js';
import {
  computeNeighborhoodAnalytics, computePriorityScore, computeResolutionAnalytics,
  detectRepeatedHotspots, detectSmartDuplicates,
} from '../services/intelligenceService.js';
import { updateReportStatusSchema, VALID_REPORT_STATUSES } from '../validators/adminValidators.js';
import { REPORT_CATEGORIES, REPORT_SEVERITIES } from '../validators/reportValidators.js';

const filters = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15),
  status: z.enum(['All', 'Awaiting Confirmation', ...VALID_REPORT_STATUSES]).default('All'),
  category: z.enum(['All', ...REPORT_CATEGORIES]).default('All'),
  severity: z.enum(['All', ...REPORT_SEVERITIES]).default('All'),
  search: z.string().trim().max(180).default(''),
  sort: z.enum(['priority', 'newest']).default('newest'),
  view: z.enum(['reports', 'duplicates', 'analytics']).optional(),
});

function intelligence(rows, scored) {
  const priorityTiers = { Urgent: 0, High: 0, Normal: 0, Low: 0, Closed: 0 };
  for (const r of scored) priorityTiers[r.priorityTier]++;
  return {
    totalReports: rows.length, priorityTiers,
    hotspots: detectRepeatedHotspots(rows),
    neighborhoodAnalytics: computeNeighborhoodAnalytics(rows),
    resolutionAnalytics: computeResolutionAnalytics(rows),
  };
}

// Reuse the calculations for the lifetime of the corresponding index snapshot.
const results = new WeakMap();
function summarize(rows) {
  if (!results.has(rows)) {
    const now = new Date();
    const scored = rows.map(r => ({ ...r, ...computePriorityScore(r, rows, now) }));
    results.set(rows, { scored, analytics: computeAdminAnalytics(rows) });
  }
  return results.get(rows);
}

async function duplicatePage(pairs, offset, size) {
  const page = pairs.slice(offset, offset + size);
  const ids = new Set(page.flatMap(p => [p.olderReport.id, p.newerReport.id]));
  const rows = await loadAdminPage([...ids]);
  const byId = new Map(rows.map(row => [row.id, row]));
  return page.filter(p => byId.has(p.olderReport.id) && byId.has(p.newerReport.id))
    .map(p => ({ ...p, olderReport: byId.get(p.olderReport.id), newerReport: byId.get(p.newerReport.id) }));
}

export async function getAdminReports(req, res, next) {
  try {
    const { status, category, severity, search, sort, page, pageSize, view } = filters.parse(req.query);
    const rows = await getAdminIndex();
    const summary = summarize(rows);
    const offset = (page - 1) * pageSize;
    const q = search.toLowerCase();
    const filtered = summary.scored.filter(r =>
      (status === 'All' || r.status === status) &&
      (category === 'All' || r.category === category) &&
      (severity === 'All' || r.severity === severity) &&
      (!q || [r.reference_code, r.title, r.location_label, r.reporter?.email, r.reporter?.full_name]
        .some(value => value?.toLowerCase().includes(q))));
    const result = {
      total: filtered.length, page, pageSize, reports: [],
      analytics: view ? summary.analytics : computeAdminAnalytics(filtered),
    };
    if (view) {
      summary.pairs ??= detectSmartDuplicates(rows);
      result.totalPairs = summary.pairs.length;
    }
    if (view === 'duplicates') {
      result.candidatePairs = await duplicatePage(summary.pairs, offset, pageSize);
    } else if (view === 'analytics') {
      result.intelligence = intelligence(rows, summary.scored);
    } else {
      if (sort === 'priority') filtered.sort((a, b) => b.priorityScore - a.priorityScore);
      const slice = filtered.slice(offset, offset + pageSize);
      const details = await loadAdminPage(slice.map(r => r.id));
      const byId = new Map(details.map(row => [row.id, row]));
      result.reports = slice.filter(r => byId.has(r.id)).map(r => ({
        ...byId.get(r.id), priorityScore: r.priorityScore,
        priorityTier: r.priorityTier, priorityFactors: r.priorityFactors,
      }));
    }
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function patchAdminReportStatus(req, res, next) {
  try {
    const reportId = z.string().uuid().parse(req.params.id);
    const parsed = updateReportStatusSchema.parse(req.body);
    const report = await updateReportStatusAsAdmin({
      reportId, adminUserId: req.user.id, status: parsed.status, note: parsed.note,
      duplicateOfId: parsed.duplicate_of_id,
      photo: req.file && { buffer: req.file.buffer, ...req.detectedImage },
    });
    return res.json({ report });
  } catch (error) {
    return next(error);
  }
}

export async function getAdminDuplicates(req, res, next) {
  try {
    const { page, pageSize } = filters.parse(req.query);
    const rows = await getAdminIndex();
    const summary = summarize(rows);
    summary.pairs ??= detectSmartDuplicates(rows);
    const candidatePairs = await duplicatePage(summary.pairs, (page - 1) * pageSize, pageSize);
    return res.json({ candidatePairs, totalPairs: summary.pairs.length, page, pageSize });
  } catch (error) {
    return next(error);
  }
}

export async function getAdminIntelligence(_req, res, next) {
  try {
    const rows = await getAdminIndex();
    return res.json(intelligence(rows, summarize(rows).scored));
  } catch (error) {
    return next(error);
  }
}
