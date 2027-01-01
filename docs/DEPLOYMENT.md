# Deploy CivicLens

Prepare a separate Supabase project as described in step 1 below. Choose a single Vercel deployment or a separate API host.

## Single Vercel deployment

Import the repository root. Configure the server and browser variables in the tables below, with the following adjustments.

- Leave `VITE_API_BASE_URL` unset. The client uses the same-origin `/api` path and `api/index.mjs` exports Express.
- Set `CLIENT_ORIGIN` and the Supabase Auth site URL to your HTTPS frontend origin. Allow the exact `/reset-password` redirect on that origin.
- Set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip`. Keep the model files in `server/models`.
- Serverless functions check overdue jobs when Operations opens. Use a continuously running API for scheduled checks.
- Follow step 4 to verify the release.

## Alternative split deployment

The repository is set up for a Vercel client, Render API and Supabase project. Use Node 24 and commit both npm lockfiles. Keep real environment files out of Git. Check provider pricing and capacity before going live. The API uses native image libraries and can load translation models into memory.

## 1. Prepare Supabase

Back up an existing database before applying changes. Choose one SQL script in the Supabase SQL editor.

- For a project already through Phase 14 that lacks neighborhood alerts, run [the alerts upgrade](../supabase/upgrades/phase15-alerts.sql).
- For a fresh installation or earlier prototype, run [the full schema](../supabase/schema.sql). Never run workflow.test.sql on a hosted project.

Set the frontend HTTPS address as the Auth site URL and allow the exact redirect URLs you use. Enable email sign-in and verify signup confirmation with a real mailbox before opening registration. Keep the issue-photos bucket private with a 5 MB limit.

To provision the first admin, verify the intended account and its confirmed email in Supabase Auth. Substitute its UUID below and check that one row is returned.

```sql
update public.profiles p set role = 'admin'
from auth.users u
where p.id = u.id and u.id = 'REPLACE_WITH_VERIFIED_USER_UUID'::uuid
and u.email_confirmed_at is not null and p.role = 'citizen'
returning p.id;
```

## 2. Configure the API

Reserve the frontend hostname first. Use [render.yaml](../render.yaml) as a Render Blueprint or set the root directory to `server`, build with `npm ci --omit=dev`, start with `npm start` and use `/api/health/ready` as the health path. Set the following environment variables in the hosting dashboard.

| Name | Value |
| --- | --- |
| NODE_ENV | production |
| CLIENT_ORIGIN | Exact frontend HTTPS origin without trailing slash. Separate multiple origins with commas. |
| SUPABASE_URL | Supabase project HTTPS URL |
| SUPABASE_ANON_KEY | Public anon or publishable key |
| SUPABASE_SERVICE_ROLE_KEY | Private service role or secret key, API only |
| ONNXRUNTIME_NODE_INSTALL_CUDA | skip for CPU hosting |

The host supplies PORT. Use a reverse proxy that sets the forwarded client IP. The API trusts one proxy hop. Rate limits are in memory per instance. For timely deadline alerts keep an API instance running continuously. A sleeping service catches up at startup and on board refresh.

Run `npm run check:deployment` from server with the target credentials to check key tables and bucket privacy. This reads metadata only. The liveness endpoint is `/api/health`. Readiness returns 503 if the API cannot read the report, dispatch or neighborhood alert table. It caches the result for ten seconds.

## 3. Configure the frontend

Import the repository into Vercel with root directory `client` and output directory `dist`. The checked-in configuration runs `npm ci` and `npm run build:deploy` and rewrites deep links to index.html.

| Name | Value |
| --- | --- |
| VITE_API_BASE_URL | https://YOUR-API-HOST/api |
| VITE_SUPABASE_URL | Same project HTTPS URL as the API |
| VITE_SUPABASE_ANON_KEY | Same public key as the API |

All VITE_ values can reach the browser. Never put a service role key in the client. Rebuild after any change. For a different static host configure the same build and SPA fallback.

## 4. Verify the release

1. Open /transparency signed out, refresh /map and check /api/health/ready on the API host.
2. In staging, create a test citizen and worker. Submit a report with a safe photo, verify the tracking link in a signed-out browser, dispatch the job, submit proof and confirm the repair. Test neighborhood opt-out.
3. Check photo loading, redirects and inbox updates on the public HTTPS origins. Check QR codes on a second device. Never publish a localhost tracking URL.
4. If an application release fails, restore the previous frontend and backend builds together. Keep additive schema changes in place unless a database rollback has been reviewed.

### Optional AI and local acceptance tests

Ollama is optional. Without it, use manual reporting, template complaints and manual repair review. For AI use a trusted private endpoint via OLLAMA_BASE_URL and set OLLAMA_VISION_MODEL and OLLAMA_TIMEOUT_MS. Photos and complaint text can reach that endpoint. Face and plate detection use bundled CPU models. Hindi free-text translation may download model weights. Review redaction before sharing.

For testing use a separate, disposable local Supabase CLI project with the schema applied. Save its CLI status output in env format outside Git. Install Chrome and run npm ci in both client and server. From server run the following, substituting the local env file path.

```sh
npm test
E2E_ENV=/path/to/local.env E2E_BUILD=1 E2E_NO_OLLAMA=1 npm run test:e2e
```

Omit E2E_NO_OLLAMA to test a running local Ollama model. The browser suite uses real test accounts and uploads, needs an empty local database and removes its fixtures after completion.
