import { validateProduction } from './config/production.js';
import { escalate } from './routes/operationsRoutes.js';
import app from './app.js';
import { env } from './config/env.js';

if (env.nodeEnv === 'production') validateProduction(env);

app.listen(env.port, () => {
  console.log(`CivicLens API listening on port ${env.port}`);
  if (env.isSupabaseConfigured) {
    const scan = () => escalate().catch(err => console.warn('Deadline scan failed', err.code));
    scan();
    setInterval(scan, 60000).unref();
  }
  if (!env.isSupabaseConfigured) {
    console.warn(
      '[Notice] Supabase credentials are not configured yet. Copy server/.env.example to server/.env when ready.',
    );
  }
});
