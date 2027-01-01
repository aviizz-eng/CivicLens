import sharp from 'sharp';
import crypto from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';

export const ISSUE_PHOTOS_BUCKET = 'issue-photos';
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour

export async function uploadIssuePhotoToStorage({ userId, buffer, mimeType, extension }) {
  if (!supabaseAdmin) {
    const err = new Error('Supabase is not configured on the server.');
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }

  try {
    // Reject truncated uploads before creating a storage object.
    await sharp(buffer, { limitInputPixels: 64000000 }).resize(1, 1).toBuffer();
  } catch {
    throw Object.assign(new Error('Choose a readable image up to 64 megapixels.'), {
      statusCode: 400, code: 'INVALID_PHOTO',
    });
  }

  const objectPath = `${userId}/${crypto.randomUUID()}.${extension}`;

  const { error } = await supabaseAdmin.storage
    .from(ISSUE_PHOTOS_BUCKET)
    .upload(objectPath, buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    const uploadErr = new Error(
      `Failed to store issue photo: ${error.message}. Make sure the "${ISSUE_PHOTOS_BUCKET}" bucket exists (run supabase/schema.sql).`,
    );
    uploadErr.statusCode = 502;
    uploadErr.code = 'STORAGE_UPLOAD_FAILED';
    throw uploadErr;
  }

  return objectPath;
}

export async function removeIssuePhotoFromStorage(objectPath) {
  if (!supabaseAdmin || !objectPath) return;
  await supabaseAdmin.storage.from(ISSUE_PHOTOS_BUCKET).remove([objectPath]);
}

export async function createSignedPhotoUrl(objectPath) {
  if (!supabaseAdmin || !objectPath) return null;

  const { data, error } = await supabaseAdmin.storage
    .from(ISSUE_PHOTOS_BUCKET)
    .createSignedUrl(objectPath, SIGNED_URL_TTL_SECONDS);

  if (error) {
    return null;
  }
  return data?.signedUrl || null;
}

export async function attachSignedPhotoUrls(reports) {
  if (!Array.isArray(reports) || reports.length === 0) {
    return [];
  }

  return Promise.all(
    reports.map(async (report) => {
      const signedUrl = report.image_path
        ? await createSignedPhotoUrl(report.image_path)
        : report.image_url || null;

      const { resolution_image_path: after, ...details } = report;
      return {
        ...details,
        image_url: signedUrl,
        resolution_image_url: after ? `/reports/${report.id}/photos/after` : null,
      };
    }),
  );
}
