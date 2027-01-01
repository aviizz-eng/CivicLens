// A signed Storage URL still includes the owner's folder. Public clients receive
// only opaque report-based media routes, including for pre-existing uploads.
const fields = [
  'id', 'reference_code', 'title', 'category', 'description', 'severity', 'status',
  'location_label', 'latitude', 'longitude', 'ai_assisted', 'ai_confidence',
  'ai_recommended_action', 'created_at', 'updated_at',
];

export const publicSelect = [
  ...fields, 'image_path', 'resolution_image_path', 'report_votes(count)',
  'status_history:report_status_history(status,note,created_at)',
].join(',');

export function publicReport(row) {
  return {
    ...Object.fromEntries(fields.map(key => [key, row[key]])),
    votes: row.report_votes?.[0]?.count ?? 0,
    image_url: row.image_path ? `/reports/${row.id}/photos/before` : null,
    resolution_image_url: row.resolution_image_path ? `/reports/${row.id}/photos/after` : null,
    status_history: (row.status_history || []).map(({ status, note, created_at }) =>
      ({ status, note, created_at })),
  };
}
