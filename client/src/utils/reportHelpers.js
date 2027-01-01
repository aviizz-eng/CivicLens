import { API_BASE_URL } from '../services/apiClient';

function photoUrl(value) {
  return value?.startsWith('/reports/') ? API_BASE_URL + value : value || null;
}

/**
 * Normalizes a Supabase/Express report row into the consistent UI shape
 * consumed by Dashboard, Interactive Map, Admin Dashboard, and ReportDetailModal.
 */
export function normalizeDbReport(row) {
  return {
    dbId: row.id,
    dispatched: row.work_orders && row.work_orders.stage !== 'Closed',
    id: row.reference_code || row.id,
    title: row.title,
    votes: row.votes ?? row.report_votes?.[0]?.count ?? 0,
    category: row.category,
    severity: row.severity,
    status: row.status,
    locationLabel: row.location_label || 'Coordinates pending label',
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    imageUrl: photoUrl(row.image_url),
    afterUrl: photoUrl(row.resolution_image_url),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    aiAssisted: Boolean(row.ai_assisted),
    aiConfidence:
      row.ai_confidence !== null && row.ai_confidence !== undefined
        ? Number(row.ai_confidence)
        : null,
    description: row.description,
    recommendedAction: row.ai_recommended_action || 'No automated recommendation attached.',
    complaintText: row.complaint_text || '',
    duplicateOfId: row.duplicate_of_id || null,
    priorityScore: row.priorityScore ?? null,
    priorityTier: row.priorityTier ?? null,
    priorityFactors: row.priorityFactors ?? null,
    reporter: row.reporter || null,
    statusHistory: Array.isArray(row.status_history)
      ? [...row.status_history]
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
          .map((entry) => ({
            status: entry.status,
            timestamp: entry.created_at,
            note: entry.note,
          }))
      : [],
  };
}
