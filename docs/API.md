# CivicLens API Documentation (Phases 2–5)

Base URL (local development): `http://localhost:5000/api`

All protected endpoints require a Supabase Auth JWT passed in the HTTP header:
```text
Authorization: Bearer <supabase_access_token>
```

---

## Health

### `GET /api/health`
Public health check reporting API status and whether Supabase credentials are configured.

---

## Authentication & Profiles

### `GET /api/auth/me`
**Auth:** Required (`Bearer` JWT)<br>
Verifies the user's Supabase token server-side and returns their PostgreSQL `profiles` record (`citizen` or `admin`).

### `PATCH /api/auth/profile`
**Auth:** Required (`Bearer` JWT)<br>
Updates `full_name` and optional `neighborhood` for the authenticated user using RLS. Rejects `role` modifications.

---

## Local AI Assistance (Ollama + Fallback)

### `GET /api/ai/status`
**Auth:** Required (`Bearer` JWT)<br>
Reports whether local Ollama is reachable and whether `OLLAMA_VISION_MODEL` is installed locally.

### `POST /api/ai/analyze`
**Auth:** Required (`Bearer` JWT) • `multipart/form-data` (`photo`)<br>
Validates the image with magic bytes and returns AI suggestions (`category`, `suggested_title`, `brief_description`, `severity`, `confidence`, `recommended_action`), or `{ aiAvailable: false, fallbackToManual: true }` when Ollama is offline.

### `POST /api/ai/complaint`
**Auth:** Required (`Bearer` JWT)<br>
Generates an editable structured complaint draft via Ollama or deterministic template fallback.

---

## Citizen Reporting, Map & Tracking

### `POST /api/reports`
**Auth:** Required (`Bearer` JWT) • `multipart/form-data`<br>
Uploads photo to private `issue-photos` bucket, creates report row in `public.reports`, inserts initial `Submitted` row in `public.report_status_history`, and returns signed image URL + `reference_code`.

### `GET /api/reports/my`
**Auth:** Required (`Bearer` JWT)<br>
Fetches real reports owned by `req.user.id` via RLS with signed photo URLs.

### `GET /api/reports/map`
Public non-PII endpoint returning civic reports with valid coordinates (`latitude`, `longitude`) for the Leaflet + OpenStreetMap view (`?category=&status=`). Never exposes `user_id` or reporter `email`.

### `GET /api/reports/track/:referenceCode`
Public non-PII lookup by `reference_code` (e.g. `CL-20261222-A1B2C3`) returning current status and timestamped status history.

---

## Admin Console (Role-Protected)

All `/api/admin/*` endpoints require both `requireAuth` and `requireAdmin` (`profiles.role === 'admin'`), returning `403 FORBIDDEN` for citizens.

### `GET /api/admin/overview`
Returns aggregate counts by status across `public.reports`.

### `GET /api/admin/reports`
Supports `?status=&category=&severity=&search=&sort=priority` filters and returns a page of reports (with reporter metadata, status history, signed photo URLs, and Phase 6 `priorityScore` / `priorityTier` / `priorityFactors`) plus computed real analytics (`byStatus`, `byCategory`, `bySeverity`).

Use `page` (starting at 1) and `pageSize` (default 15, maximum 50) for both reports and duplicate pairs. The console requests `view=reports`, `view=duplicates` or `view=analytics` for one combined response per tab. The summary is citywide, and the filtered report count is in `total`. Priority combines severity, age and nearby active issues. AI confidence does not affect priority.

### `PATCH /api/admin/reports/:id/status`
Updates a report's `status` (`Submitted` | `Under Review` | `In Progress` | `Resolved` | `Rejected`), optionally sets `duplicate_of_id`, and appends a timestamped entry to `public.report_status_history`. Send JSON with `status`, a public `note` and optional `duplicate_of_id`, or multipart with those fields and a `photo` for a resolved issue. Empty multipart duplicate IDs clear a link. The database commits status, history and any inbox entries together.

### `GET /api/admin/duplicates`
Returns a page of smart duplicate candidates combining proximity within 200 m, category alignment, and 64-bit `dHash` perceptual image similarity (`combinedScore`, `distanceMeters`, `imageSimilarity`).

### `GET /api/admin/intelligence`
Returns Phase 6 intelligence metrics computed from real database records: `priorityTiers`, `hotspots` (repeated same-category clusters within 250 m), `neighborhoodAnalytics`, and `resolutionAnalytics` (average, median, fastest, slowest resolution hours).


### Public photo previews

The map and tracking responses contain API-relative `image_url` and `resolution_image_url` values when available. Prefix them with the API base including `/api`. `GET /api/reports/:id/photos/before` and `/after` return WebP images with metadata stripped.

## Community

All routes below require a bearer token. Paths are relative to `/api/community`. The report identifier is its database UUID.

| Method and path | Behavior |
| --- | --- |
| `GET /nearby?latitude=19.076&longitude=72.8777&category=Pothole` | Up to five open same-category matches within 150 m, sorted by distance |
| `GET /:id?page=1` | Vote count and viewer state, ten comments per page and feedback for the reporter or admin |
| `PUT /:id/vote` | Send `{"voted":true}` to follow, or false to withdraw. Each user has one vote per issue. |
| `POST /:id/comments` | Send `body` with 1–1000 characters shared with signed-in members |
| `DELETE /:id/comments/:commentId` | Author or administrator only |
| `PUT /:id/feedback` | Reporter only on resolved issues. Send integer `rating` from 1 to 5 and optional `note` up to 500 characters. |
| `GET /notifications` | Latest 30 inbox entries for this account |
| `PATCH /notifications` | Mark the caller's matching entries read using an array of up to 30 UUIDs in `ids` |

## Phase 10 municipal workflow

All routes require a bearer token. All POST actions below use the report UUID and the exact current order timestamp as `version`. Use null for first dispatch. On 409 refresh the ticket and review changes before retrying.

| Method and path | Access and payload |
| --- | --- |
| GET /api/operations | Admin sees open reports and staff. Worker sees own open jobs and staff record. |
| PUT /api/operations/staff | Admin sends verified account email and department from the board. A null department revokes access. Reassign open jobs first. |
| POST /api/operations/:id/assign | Admin sends worker UUID in worker, ISO timestamp with offset in due, and version. |
| POST /api/operations/:id/start | Assigned worker sends version. |
| POST /api/operations/:id/finish | Assigned worker sends multipart photo, public note (3–500 characters) and version. |
| POST /api/operations/:id/return | Reporter sends public note (3–500 characters) and version from the community endpoint. |
| POST /api/operations/:id/confirm | Reporter sends version from the community endpoint. |

## Department performance

Admin-only `GET /api/operations/performance?days=30` accepts 7, 30 (default), 90 or 0 (all time). Returns `days` and `rows` with department, active, overdue, awaiting, closed, on_time, avg_hours, ratings and avg_rating. The time window applies only to closure metrics. The on_time field is a count. Both averages are nullable. The service-only SQL function returns aggregate rows without worker or reporter identifiers. The browser exports these rows locally.

## Personal civic impact

Authenticated `GET /api/community/impact` returns numeric counts for `reports`, `resolved`, `rated`, `supporters` and `supported`. The API uses the signed-in user ID and ignores query parameters. The service-only aggregate counts each supporter once across all eligible reports and each backed report once. Responses use no-store and contain no identities or report details.

## Public transparency

`GET /api/reports/transparency?days=30` needs no session. The accepted submission windows are 7, 30 (default), 90 and 0 (all time). Invalid values return 400. The response contains `asOf` (API response time), `days` and `rows`. Each row contains category, current status, department (null if no work order) and total. The browser filters these counts by category. Rejected and duplicate reports are excluded in PostgreSQL. The response omits individual records, identifiers, dates of individual submissions, locations, photos and free text.

## Neighborhood alerts

Authenticated GET, PUT and DELETE on `/api/community/alerts` operate only on the account associated with the bearer token. GET returns `{ "alert": null }` when disabled. PUT replaces the setting with numeric latitude and longitude, radius_m (500, 1000, 2000 or 5000), and category (a report category or null for all). DELETE removes it. The response always contains the resulting alert or null. Extra fields are rejected.

New matching submissions create a “New nearby report” item in the existing notifications endpoint. Matching uses great-circle distance and includes the radius boundary. No historical notifications are generated when changing settings.
