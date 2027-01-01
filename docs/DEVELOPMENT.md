# CivicLens development guide

[Overview](../README.md) · [Setup](#setup-instructions) · [Verification](#verification-commands) · [Deployment](DEPLOYMENT.md)

## Project Structure
```text
.
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── components/     # Auth guards, layout, dashboard & feedback UI
│   │   ├── context/        # AuthContext (Supabase session + Express profile)
│   │   ├── data/           # Sample dashboard reports
│   │   ├── pages/          # Reporting, map, dashboard, auth and admin pages
│   │   └── services/       # supabaseClient & apiClient
│   ├── .env.example
│   └── package.json
├── server/                 # Node.js + Express backend API
│   ├── src/
│   │   ├── config/         # env & Supabase server clients
│   │   ├── controllers/    # health, auth, report handlers
│   │   ├── middleware/     # requireAuth, requireAdmin, errorHandler
│   │   ├── routes/         # Express route definitions
│   │   └── validators/     # Zod request schemas
│   ├── tests/              # Node test runner unit tests
│   ├── .env.example
│   └── package.json
├── supabase/
│   └── schema.sql          # PostgreSQL tables, triggers, and RLS policies
├── docs/
│   ├── API.md              # Backend endpoint documentation
│   ├── DEPLOYMENT.md       # Free-tier deployment guide & limitations
│   └── SECURITY.md         # Security & RLS architecture notes
└── README.md
```

## Setup Instructions

### 1. Install Dependencies
Use Node 24 and start in the repository root.
```bash
npm --prefix client ci
npm --prefix server ci
```

### 2. Configure Supabase (Free Tier)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste [supabase/schema.sql](../supabase/schema.sql), and click **Run**.
3. Go to **Project Settings → API** and copy your Project URL, `anon` public key, and `service_role` secret key.
4. Create `client/.env.local` from `client/.env.example`:
   ```env
   VITE_API_BASE_URL=http://localhost:5000/api
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
   ```
5. Create `server/.env` from `server/.env.example`:
   ```env
   PORT=5000
   NODE_ENV=development
   CLIENT_ORIGIN=http://localhost:5173
   SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   SUPABASE_ANON_KEY=YOUR-ANON-KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-KEY
   ```
   *(Never commit `.env` or `.env.local`, and never put `SUPABASE_SERVICE_ROLE_KEY` in `client/`.)*

### 3. Run Backend & Frontend
Terminal 1 (Express API):
```bash
cd server
npm run dev
```
Terminal 2 (React Frontend):
```bash
cd client
npm run dev
```

### 4. Optional: Enable Local Ollama Vision AI (Phase 4)
Manual reporting works without Ollama. To enable local AI image analysis and complaint drafting on macOS (Apple M4, 16 GB RAM recommended model `qwen2.5vl:3b`):
```bash
brew install ollama
ollama serve
# In another terminal:
ollama pull qwen2.5vl:3b
```
Update `server/.env` if you choose another model tag (`OLLAMA_VISION_MODEL=qwen2.5vl:7b`).

### 5. Optional: Promote a Test User to Admin
By default every new account receives the `citizen` role. To test admin authorization (`GET /api/admin/overview`), run this in Supabase SQL Editor after signing up:
```sql
update public.profiles
set role = 'admin'
where email = 'your-test-email@example.com';
```

## Verification Commands
```bash
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
```

### Local end-to-end test

Use a dedicated, empty **local** Supabase instance with `supabase/schema.sql` applied and email confirmation disabled. Install the client and server dependencies, have Chrome installed, and use the manual reporting mode below. Run these commands from the repository root with the path to your local Supabase project.

```bash
envfile=$(mktemp)
supabase status --workdir /path/to/local/project -o env > "$envfile"
E2E_NO_OLLAMA=1 E2E_ENV="$envfile" npm --prefix server run test:e2e
unlink "$envfile"
```

The test uses two citizen accounts, an admin, two submitted reports and fourteen closed fixtures for pagination. It checks nearby matches, votes, comments, inbox updates, public photo privacy and resolution ratings. Use the SQL test in [supabase/workflow.test.sql](../supabase/workflow.test.sql) on the local instance to verify rollback and reopening behavior.

The test requires a loopback Supabase API URL and starts web and API servers on ports 55173 and 55000. It uses generated accounts, simulated coordinates and a synthetic image to check signup, login, access controls, profile editing, manual reports, private photo storage, duplicate review, resolution and public tracking. It removes the test users and photos after the run. Keep the temporary file containing local credentials outside the repository.

For the AI path, start Ollama with the configured model and omit `E2E_NO_OLLAMA=1`.

### Password recovery on staging

In `server/`, configure the same Supabase project used by your staging deployment. Run `TEST_LIVE_RECOVERY=https://your-staging-host.example node tests/recovery.e2e.js` with the actual staging origin. For a separate API host, set `VITE_API_BASE_URL` to the staging API URL including `/api` and without a trailing slash. This creates and removes a temporary user. It substitutes an admin-generated recovery link for email delivery. Verify inbox delivery separately.

## Development milestones
- **Phase 1 (Complete):** Project setup, Tailwind civic-tech UI, Public Landing Page, Demo Citizen Dashboard.
- **Phase 2 (Complete):** Express API foundation, Supabase PostgreSQL schema & RLS policies, JWT + role-based authorization middleware, Sign-Up/Login UI, Protected Routes, Profile editing, and live DB Citizen Dashboard integration.
- **Phase 3 (Complete):** Complete issue reporting workflow (`/report`), client + server image validation (MIME + magic bytes, max 5 MB), private Supabase Storage (`issue-photos`) with signed URLs, consent-based Leaflet + OpenStreetMap location picker, database persistence, confirmation with `reference_code`, and photo/coordinate display in Dashboard details.
- **Phase 4 (Complete):** Backend Ollama vision AI service (`/api/ai/status`, `/api/ai/analyze`, `/api/ai/complaint`), editable AI suggestion preview, structured complaint draft generation & persistence, and graceful manual-reporting + template fallbacks when Ollama is offline.
- **Phase 5 (Complete):** Interactive community Leaflet map (`/map`) with category/status filters and Reference ID status tracking, timestamped `report_status_history`, and role-protected Admin Console (`/admin`) with search, filtering, status management, real DB analytics, and candidate duplicate review.
- **Phase 6 (Complete):** Perceptual image hashing (`dHash` via `sharp`) + proximity/category duplicate scoring, severity + age + cluster priority scoring, Leaflet canvas issue density heatmap layer (`Pins | Heatmap | Both`), repeated issue hotspot detection (250 m), neighborhood-level analytics, and resolution-time analytics.
- **Phase 7 (Complete):** API rate limiting, UUID/query parameter hardening, PostgreSQL error hygiene, React `ErrorBoundary`, lazy route splitting, 320px responsive polish, SPA deployment rewrites (`vercel.json`, `_redirects`), [SECURITY.md](SECURITY.md), and [DEPLOYMENT.md](DEPLOYMENT.md).
- **Phase 8 — Community participation.** Find open reports within 150 m of a pin, upvote to receive in-app updates, discuss issues with other signed-in residents, compare before and after photos and rate a completed repair.

## Upgrading from the previous prototype

Apply [supabase/schema.sql](../supabase/schema.sql) in the Supabase SQL editor when deploying this version. The script preserves existing rows, installs database functions and enables the inbox publication when available. Coordinate the server rollout with the schema change. The previous API writes history separately and is incompatible with the new submission trigger. Run [supabase/workflow.test.sql](../supabase/workflow.test.sql) only in a local test database.

- Pin a location and pick a category to see up to five nearby open reports. Reviewing a match keeps your draft intact.
- Open a report from the map to upvote or discuss it. The bell lists the latest 30 status updates for submitted and upvoted reports.
- In the admin console, choose **Resolved** to attach an optional public repair photo. The original reporter can submit or edit a private 1–5 rating. Reopening the report clears the previous rating and repair photo.

## Phase 9 · Assisted review

- Use **Auto-blur faces and plates** before submitting a citizen photo. OpenCV YuNet runs locally on the Express server. Check the preview for missed subjects and use **Cover an area manually** to drag a solid mask over them. The submitted photo is the edited preview. To start over, remove it and select the original again.
- Hindi drafts use a category-specific subject, fixed civic terminology and local English-to-Hindi translation for other short observations. The first free-form translation can download about 112 MB of [OPUS-MT weights](https://huggingface.co/Xenova/opus-mt-en-hi). Location labels and coordinates stay unchanged. Uncertain details can appear under मूल विवरण in their original wording. Check the draft against the original before submitting.
- Speech input depends on the browser. Review transcriptions before saving. Admins can compare repair photos with Ollama before deciding whether to close a report.
- The standard browser suite tests speech with a simulated transcript. For the additional photo regression checks, supply PHASE9_FIXTURES pointing at a temporary directory with face.jpg (OpenCV messi5), plate.jpg (OpenCV LPD YuNet result-1), india.jpg (same truck with a synthetic registration), and both.jpg (1100×414 canvas, face image at 0,0 and synthetic plate image at 550,0). These files are test inputs only and are not bundled.

## Phase 10 · Municipal operations

Apply the full updated [schema](../supabase/schema.sql) before restarting Express and rebuilding the client. Existing accounts keep their roles.

1. As an admin, open **Operations → Field staff**. Add a verified account by email and select its department. Have the worker refresh their session.
2. Review the report, expand it in Operations and set the worker and a future deadline in local time. Dispatch moves the report to Under Review. Reassignment restarts the job. Undispatched reports still support the original admin workflow.
3. The worker opens **My jobs**, starts work and uploads a completion photo with a public note. Use photos and notes suitable for public viewing.
4. The reporter opens the report and confirms the repair or explains what still needs work. Returning it removes the previous proof and lets the worker submit a replacement. Confirmation resolves the report and enables feedback.

Express checks deadlines every minute and on board refresh. Workers and admins receive inbox alerts at the deadline and again after 24 hours. Alerts pause during reporter review. A scan after downtime sends only the highest applicable alert. Keep the API running for timely alerts.

## Phase 11 · Department performance

Apply the updated [schema](../supabase/schema.sql), restart the API and rebuild the client. As an admin, open **Operations → Department performance**. Choose 7, 30 or 90 days, or all closures. Export CSV downloads the same aggregate rows displayed in the panel. The dispatch search and team filters only affect the job list.

- Active includes assigned and working jobs. Overdue is the subset past its deadline. Awaiting counts jobs with the reporter. These counts always reflect the latest board refresh.
- The selected period covers work orders confirmed during that rolling window. On-time percentage compares the final proof submission with the current assignment deadline. Average hours include the entire interval from citizen report to confirmation.
- Ratings only include submitted feedback. A dash means there is no measurement. CSV uses blank values for missing averages and 0 for an unlimited closure period.
- Departments appear when they have current work or qualifying closures. Reassigned jobs count under their latest department. Reopened orders and reports resolved outside dispatch do not count as confirmed closures.

## Phase 12 · Personal civic impact

Apply the updated [schema](../supabase/schema.sql), restart Express and rebuild the client. Open **Profile → Your civic impact**. Use **Refresh impact** to update the numbers after activity in another tab.

The private panel counts eligible reports, resolutions, distinct repairs rated, unique supporters and other citizens’ issues backed. The first report, first resolution, first supporter and first vote for another reporter each earn a badge. Rating three different resolved issues earns Review regular. The rating value has no effect.

Badges reflect current records. Removing a vote or reopening an issue can reverse progress. Rejected reports, duplicates and self-votes do not count. No separate rewards table or backfill is needed.

## Phase 13 · Offline report drafts

Open **Report** while signed in and online. Once the form loads, you can keep editing during a connection loss. Choose **Save draft** to keep the current photo, pin, report details, language and complaint in this browser. Choose **Update draft** after further edits, including any photo redaction. The form saves only when asked.

Reopen **Report** on the same browser and account, choose **Restore draft**, review the contents and submit when connected. Reconnecting never sends a report automatically. A successful submission deletes the saved version you restored. Submitting a separate report leaves the saved draft intact. If a submission times out, check the dashboard before retrying to avoid an accidental duplicate.

Each account has one local slot. **Delete draft** removes the stored copy and keeps the open form. The draft survives sign-out. Browser storage is local and unencrypted by the app. Avoid shared devices. Clearing site data or browser eviction can remove drafts. Loading the app from scratch, sign-in, online maps and server features still require connectivity. There is no database migration for Phase 13.

## Phase 14 · Public transparency

Apply the updated [schema](../supabase/schema.sql), restart Express and rebuild the client. Visitors can open **See citywide progress** on the home page or **Public transparency** in the footer. The page at `/transparency` requires no account.

Choose a submission window and issue category to see current open and resolved counts, resolution percentage, status breakdown and assigned departments. The default covers reports submitted in the past 30 days. Refresh statistics to fetch the latest snapshot.

The denominator includes all matching reports except rejections and duplicates. A report awaiting citizen confirmation remains open. Reports without a work order appear under **No dispatch record**, including those handled manually by admins. The admin performance panel uses the confirmation date for its closure window, so its totals can differ.

## Phase 15 · Neighborhood alerts

Apply the updated [schema](../supabase/schema.sql) before restarting Express and rebuilding the client. Open **Profile → Neighborhood alerts**. Use the location button or enter a coordinate pair, select a radius from 500 m to 5 km and choose a category or all categories. Select **Save alerts** to opt in.

The bell shows matching new reports from other people. Open a notification to review the report. The feature uses one fixed point per account, with no continuous tracking or external push messages. New submissions can still be rejected during later review. Turning alerts off deletes the saved location and stops future matches. Existing inbox items remain.

## Phase 16 · Share a report

Open **Share report** on a submission receipt or a live report detail screen. Copy the tracking link or download a PNG QR code. The browser generates the QR locally. Recipients can open the link without signing in and choose **Refresh status** for updates. Demo reports have no share controls.

Use your deployed HTTPS site when sharing between devices. A localhost link on a phone points to the phone itself. The host must serve the client entry point for /track/* routes. If clipboard permission is unavailable, select the link and copy it manually.

Run `npm ci` in client and server to install the QR encoder and browser test decoder. Rebuild the client. Phase 16 uses the existing public tracking endpoint and requires no new database migration.
