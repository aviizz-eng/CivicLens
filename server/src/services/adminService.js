import { supabaseAdmin } from '../config/supabase.js';
import { attachSignedPhotoUrls, removeIssuePhotoFromStorage, uploadIssuePhotoToStorage } from './storageService.js';

const EARTH_RADIUS_METERS = 6371000;

/**
 * Computes great-circle Haversine distance in meters between two WGS84 coordinates.
 */
export function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Finds candidate duplicate report pairs sharing the same category within maxDistanceMeters.
 * Excludes already Resolved/Rejected reports from active review pairs.
 */
export function findCandidateDuplicates(reports, maxDistanceMeters = 150) {
  const active = reports.filter(
    (r) =>
      typeof r.latitude === 'number' &&
      typeof r.longitude === 'number' &&
      r.status !== 'Resolved' &&
      r.status !== 'Rejected',
  );

  const pairs = [];
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      if (a.category !== b.category) continue;

      const distanceMeters = calculateDistanceMeters(
        a.latitude,
        a.longitude,
        b.latitude,
        b.longitude,
      );

      if (distanceMeters <= maxDistanceMeters) {
        pairs.push({
          distanceMeters,
          category: a.category,
          olderReport: new Date(a.created_at) <= new Date(b.created_at) ? a : b,
          newerReport: new Date(a.created_at) <= new Date(b.created_at) ? b : a,
        });
      }
    }
  }

  return pairs.sort((p1, p2) => p1.distanceMeters - p2.distanceMeters);
}

export function computeAdminAnalytics(reports) {
  const byStatus = {};
  const byCategory = {};
  const bySeverity = {};

  for (const r of reports) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    byCategory[r.category] = (byCategory[r.category] || 0) + 1;
    bySeverity[r.severity] = (bySeverity[r.severity] || 0) + 1;
  }

  return {
    totalReports: reports.length,
    byStatus,
    byCategory,
    bySeverity,
  };
}

// Read only fields needed for filtering, matching and citywide analytics. Fetch
// full descriptions, history notes and media for the visible page separately.
async function loadIndex() {
  const rows = [];
  for (;;) {
    const query = supabaseAdmin.from('reports')
      .select(`id,reference_code,title,category,severity,status,location_label,
        latitude,longitude,image_dhash,duplicate_of_id,created_at,updated_at,
        reporter:profiles!reports_user_id_fkey(full_name,email),
        status_history:report_status_history(status,created_at)`)
      .order('id').limit(500);
    if (rows.length) query.gt('id', rows.at(-1).id);
    const { data, error } = await query;
    if (error) throw error;
    if (!data.length) break;
    rows.push(...data);
    if (data.length < 500) break;
  }
  rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return rows;
}

let indexPromise;
let expiresAt = 0;

export function invalidateAdminIndex() {
  indexPromise = null;
}

export function getAdminIndex() {
  if (!indexPromise || Date.now() >= expiresAt) {
    expiresAt = Date.now() + 15000;
    indexPromise = loadIndex().catch(error => {
      invalidateAdminIndex();
      throw error;
    });
  }
  return indexPromise;
}

export async function loadAdminPage(ids) {
  if (!ids.length) return [];
  const { data, error } = await supabaseAdmin.from('reports')
    .select(`*, work_orders(stage), report_votes(count), reporter:profiles!reports_user_id_fkey(id,full_name,email,neighborhood),
      status_history:report_status_history(id,status,note,created_at)`)
    .in('id', ids);
  if (error) throw error;
  return attachSignedPhotoUrls(data);
}

export async function updateReportStatusAsAdmin({
  reportId, adminUserId, status, note, duplicateOfId, photo,
}) {
  if (duplicateOfId === reportId) {
    throw Object.assign(new Error('A report cannot be a duplicate of itself.'), {
      statusCode: 400, code: 'INVALID_DUPLICATE_TARGET',
    });
  }
  if (photo && status !== 'Resolved') {
    throw Object.assign(new Error('Attach a repair photo only when resolving a report.'), {
      statusCode: 400, code: 'INVALID_REPAIR_STATUS',
    });
  }
  const path = photo ? await uploadIssuePhotoToStorage({ userId: adminUserId, ...photo }) : null;
  const { data, error } = await supabaseAdmin.rpc('review_report', {
    p_id: reportId, p_admin: adminUserId, p_status: status, p_note: note,
    p_duplicate: duplicateOfId ?? null, p_set_duplicate: duplicateOfId !== undefined,
    p_photo: path,
  });
  if (error || !data) {
    if (path) await removeIssuePhotoFromStorage(path);
    if (error) throw error;
    throw Object.assign(new Error('Report not found.'), { statusCode: 404, code: 'REPORT_NOT_FOUND' });
  }
  invalidateAdminIndex();
  if (data.obsolete_photo) await removeIssuePhotoFromStorage(data.obsolete_photo);
  const [report] = await attachSignedPhotoUrls([data.report]);
  return report;
}
