import { publicReport, publicSelect } from './publicReport.js';
import { invalidateAdminIndex } from './adminService.js';
import crypto from 'node:crypto';
import { createSupabaseUserClient, supabaseAdmin } from '../config/supabase.js';
import { computeImageDHash } from './imageSimilarityService.js';
import {
  attachSignedPhotoUrls,
  createSignedPhotoUrl,
  removeIssuePhotoFromStorage,
  uploadIssuePhotoToStorage,
} from './storageService.js';

export function generateReferenceCode(now = new Date()) {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CL-${yyyy}${mm}${dd}-${suffix}`;
}

export async function createCitizenReport({
  userId,
  accessToken,
  payload,
  fileBuffer,
  detectedImage,
}) {
  const userClient = createSupabaseUserClient(accessToken);
  if (!userClient) {
    const err = new Error('Supabase is not configured on the server.');
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }

  const [imagePath, imageDhash] = await Promise.all([
    uploadIssuePhotoToStorage({
      userId,
      buffer: fileBuffer,
      mimeType: detectedImage.mimeType,
      extension: detectedImage.extension,
    }),
    computeImageDHash(fileBuffer),
  ]);

  const referenceCode = generateReferenceCode();

  const { data: createdReport, error: insertError } = await userClient
    .from('reports')
    .insert({
      reference_code: referenceCode,
      user_id: userId,
      title: payload.title,
      category: payload.category,
      severity: payload.severity,
      description: payload.description,
      location_label: payload.location_label,
      latitude: payload.latitude,
      longitude: payload.longitude,
      image_path: imagePath,
      image_dhash: imageDhash,
      status: 'Submitted',
      ai_assisted: Boolean(payload.ai_assisted),
      ai_confidence: payload.ai_confidence ?? null,
      ai_suggested_category: payload.ai_suggested_category || null,
      ai_recommended_action: payload.ai_recommended_action || null,
      complaint_text: payload.complaint_text || null,
    })
    .select(
      `
      id,
      reference_code,
      title,
      category,
      description,
      severity,
      status,
      location_label,
      latitude,
      longitude,
      image_path,
      ai_assisted,
      ai_confidence,
      ai_suggested_category,
      ai_recommended_action,
      complaint_text,
      created_at,
      updated_at
    `,
    )
    .single();

  if (insertError) {
    await removeIssuePhotoFromStorage(imagePath);
    throw insertError;
  }

  invalidateAdminIndex();
  const { data: historyRow } = await userClient.from('report_status_history')
    .select('id, status, note, created_at').eq('report_id', createdReport.id)
    .eq('status', 'Submitted').order('created_at').limit(1).maybeSingle();

  const signedUrl = await createSignedPhotoUrl(imagePath);

  return {
    ...createdReport,
    image_url: signedUrl,
    status_history: historyRow ? [historyRow] : [],
  };
}

export async function listCitizenReports({ userId, accessToken }) {
  const userClient = createSupabaseUserClient(accessToken);
  if (!userClient) {
    const err = new Error('Supabase is not configured on the server.');
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }

  const { data, error } = await userClient
    .from('reports')
    .select(
      `
      id,
      reference_code,
      title,
      category,
      description,
      severity,
      status,
      location_label,
      latitude,
      longitude,
      image_path,
      image_url,
      resolution_image_path,
      ai_assisted,
      ai_confidence,
      ai_recommended_action,
      complaint_text,
      duplicate_of_id,
      created_at,
      updated_at,
      status_history:report_status_history(id, status, note, created_at)
    `,
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return attachSignedPhotoUrls(data || []);
}

/**
 * Fetches non-PII civic reports with valid coordinates for the public Leaflet map.
 * Never exposes reporter emails or user_ids.
 */
export async function listPublicMapReports({ category, status } = {}) {
  if (!supabaseAdmin) {
    return { configured: false, reports: [] };
  }

  let query = supabaseAdmin
    .from('reports')
    .select(publicSelect)
    .not('latitude', 'is', null)
    .not('longitude', 'is', null)
    .order('created_at', { ascending: false });

  if (category && category !== 'All') {
    query = query.eq('category', category);
  }
  if (status && status !== 'All') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  const reports = (data || []).map(publicReport);
  return { configured: true, reports };
}

export async function trackReportByReferenceCode(referenceCode) {
  if (!supabaseAdmin) {
    const err = new Error('Supabase is not configured on the server.');
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }

  const normalizedCode = referenceCode.trim().toUpperCase();
  const { data, error } = await supabaseAdmin
    .from('reports')
    .select(publicSelect)
    .eq('reference_code', normalizedCode)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return publicReport(data);
}
