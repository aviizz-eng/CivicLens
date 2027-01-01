# CivicLens Security Architecture

CivicLens applies defense-in-depth across the browser, Express API, and PostgreSQL database:

1. **Zero Private Secrets in Frontend**
   - `client/` only receives `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_BASE_URL`.
   - `SUPABASE_SERVICE_ROLE_KEY` and `OLLAMA_BASE_URL` remain strictly in `server/.env`.

2. **Authentication & Server-Side Role Verification**
   - Express `requireAuth` validates the `Authorization: Bearer <jwt>` against Supabase Auth (`getUser`) and loads the user's `role` directly from `public.profiles`—never trusting a role sent by the browser.
   - `requireAdmin` enforces `role === 'admin'` on all `/api/admin/*` routes (`403 Forbidden` for citizens).

3. **PostgreSQL Row Level Security (RLS) & Triggers**
   - `on_auth_user_created` forces every newly registered user to `role = 'citizen'`.
   - `trg_prevent_role_escalation` blocks non-admins from updating their own `role` column even via direct Supabase REST calls.
   - Citizens can read/insert only their own rows in `public.reports`; status updates go through the service-only `review_report` function, which verifies the administrator and writes history in the same transaction.

4. **File Upload Hardening**
   - `multer` memory storage enforces a `5 MB` cap and single-file limit.
   - `detectImageFormat` inspects file **magic bytes** (JPEG, PNG, WebP) rather than trusting file extensions or browser `Content-Type` headers.
   - Photos live in a **private** Supabase Storage bucket (`issue-photos`) and use 1-hour signed URLs for private originals. Public views use server-rendered previews without storage paths or embedded metadata.

5. **Input Validation, Rate Limiting & Error Hygiene**
   - All JSON/multipart inputs and route UUIDs are validated with `zod`.
   - `helmet` security headers, explicit `CLIENT_ORIGIN` CORS allowlist, and in-memory fixed-window rate limiters (`120 req/min` general API, `20 req/min` uploads & AI analysis) protect free-tier resources.
   - Production `errorHandler` maps database syntax/conflict codes (`22P02`, `23505`) cleanly and suppresses internal stack traces.

6. **Community visibility**
   - The public map shares the exact pin, location label, report text, photos, status notes and vote total. Contributors should omit personal information. Public previews strip metadata. Face and plate masking is optional and must be checked by the submitter. The original is processed on the Express server during scanning.
   - Votes, comments and feedback are accessed through authenticated API routes. Comments show a role label instead of a name. Only the reporter and administrators can read repair feedback.
   - Status changes notify the reporter and current upvoters once each. The inbox uses recipient-only RLS for Supabase Realtime. The browser also refreshes on focus and every 20 seconds while visible.

## Municipal operations

Field staff and work orders are private tables. Only the API service role can invoke their mutation functions. The server derives the actor from the authenticated session. Dispatch excludes the reporter as worker. Active orders block manual admin status changes. Reporters should review the current repair photo before confirming. Repair photos and timeline notes are public, including the reason for requesting further work. Keep contact details and sensitive information out of both.

## Local report drafts

The report form stores an explicit snapshot in IndexedDB keyed by the authenticated account ID. This separates accounts in the interface. Anyone with access to the browser profile or same-origin script execution could read local data, including precise coordinates and photos. Use a private device and delete drafts when finished. If you redact a photo after saving, update or delete the earlier draft. Each update and removal checks the saved revision within one transaction to preserve newer changes from other tabs.

## Neighborhood alerts

Location preferences are opt-in. The browser requests geolocation only when the alert location button is pressed. Saving sends the selected point to the API. Row level security and revoked client table privileges restrict access. The API scopes preference queries to the authenticated account and disables response caching. The report insert trigger runs with a fixed search path and sends no subscriber information to the reporter. Disabling alerts removes the preference without deleting old notifications.

## Sharing report links

A QR code contains the browser origin and a public /track/ path with the reference code. The browser generates it on device. Anyone who receives a link can view the existing public report, including its location, photos, description and status notes. Review those details before sharing. Links carry no session token and grant no additional permissions.
