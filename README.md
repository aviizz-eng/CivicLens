# CivicLens

[![License: MIT](https://img.shields.io/badge/license-MIT-0f766e)](LICENSE) ![Node.js 24](https://img.shields.io/badge/Node.js-24-2563eb) ![Prototype complete](https://img.shields.io/badge/prototype-complete-0f766e)

[Live demo](https://civiclens-aviizz.vercel.app) · [Try the sample dashboard](https://civiclens-aviizz.vercel.app/dashboard) · [Run locally](docs/DEVELOPMENT.md#setup-instructions)

CivicLens follows a neighborhood problem from the first photo to a verified repair. Residents can report a pothole, follow the crew’s progress and send the job back if the repair falls short.

[![CivicLens dashboard showing six sample reports, their repair status and category breakdown](docs/images/dashboard.jpg)](https://civiclens-aviizz.vercel.app/dashboard)

## Try it without an account

1. Open the [dashboard](https://civiclens-aviizz.vercel.app/dashboard) while signed out. Select **Deep pothole near bus bay entrance** to see its status history.
2. Filter by **Resolved** to find completed repairs in the sample data.
3. Explore the [issue map](https://civiclens-aviizz.vercel.app/map) and [citywide progress](https://civiclens-aviizz.vercel.app/transparency). These views use submitted reports, so the numbers can differ from the sample dashboard.

## Run on your machine

Use Node.js 24 and npm. From the root of your clone, start the sample dashboard without an API key or database.

```sh
npm --prefix client ci
npm --prefix client run dev
```

Open [localhost:5173/dashboard](http://localhost:5173/dashboard) or append `/dashboard` to the URL printed by Vite. The sample reports are read-only. The map, citywide statistics and account features need the API and a configured Supabase project.

### Enable the full workflow

1. Stop Vite. Install the API dependencies and copy the example files on a fresh checkout.

   ```sh
   npm --prefix server ci
   cp client/.env.example client/.env.local
   cp server/.env.example server/.env
   ```

2. Run [schema.sql](supabase/schema.sql) in an empty Supabase project. Set the project URL and public key in both files. Put the service role key only in `server/.env`. See the [configuration guide](docs/DEVELOPMENT.md#setup-instructions) for variable names.
3. Set the Auth site URL to `http://localhost:5173` and allow `http://localhost:5173/reset-password`. For email links, configure a mail provider or use local Supabase mail capture.
4. Run `npm --prefix server run dev` and `npm --prefix client run dev` in separate terminals. Open [API health](http://localhost:5000/api/health) and check that `supabaseConfigured` is true. Run `npm --prefix server run check:deployment` to verify tables and storage.

### Test a repair with fictional data

Create separate reporter, administrator and worker accounts. [Promote the test administrator](docs/DEVELOPMENT.md#5-optional-promote-a-test-user-to-admin) in your own database. Use separate browser profiles to switch roles.

- **Reporter** — submit a sample issue with a safe test image and save the reference code.
- **Administrator** — register the worker under Operations → Field staff, then assign the report and a deadline.
- **Worker** — open My jobs, start the repair and upload a completion photo.
- **Reporter** — confirm the repair. Open the shared tracking link signed out and check the final status.

## How a report moves through CivicLens

| Who | What they can do |
| --- | --- |
| Resident | Pin a location, review nearby matches, cover faces and plates, and submit a photo. Save an offline draft if the connection drops. |
| Neighbor | Follow an existing issue, comment, vote or opt into alerts within a chosen radius. |
| Administrator | Review possible duplicates, prioritize reports and assign a worker and deadline. |
| Field worker | Start a job and upload a completion photo and repair note. |
| Original reporter | Review the repair, confirm it or explain what still needs work. Share progress by link or QR code. |

## How it’s built

- **Client** — React, Vite and Tailwind CSS, with Leaflet and OpenStreetMap for location selection.
- **API** — Node.js and Express validate submissions and enforce role permissions. Vercel serves the client and API under one origin.
- **Data** — Supabase Auth, PostgreSQL with row-level security and private photo storage.
- **Assisted reporting** — ONNX detectors suggest areas to blur. Users can review and correct the preview. Optional local Ollama support helps draft complaints.

## Prototype scope

This is a demonstration project. Use sample data and avoid uploading personal information. Submitting reports requires an account. Email confirmation and password recovery depend on the configured mail provider. The hosted demo runs without Ollama and checks overdue jobs when Operations opens.

## Development and testing

Use Node.js 24 and follow the [setup guide](docs/DEVELOPMENT.md#setup-instructions) to configure a separate Supabase project. After installing dependencies, run these checks from the repository root.

```sh
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
```

[Browser tests](docs/DEVELOPMENT.md#local-end-to-end-test) · [API](docs/API.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) · [Model licenses](server/models/README.md) · [Development milestones](docs/DEVELOPMENT.md#development-milestones)

## Contributing and licensing

[Contribution guide](CONTRIBUTING.md) · [MIT License](LICENSE)

The application code is MIT licensed. Bundled face and plate detectors retain their [own licenses](server/models/README.md). Review separate terms for any optional models you download. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
