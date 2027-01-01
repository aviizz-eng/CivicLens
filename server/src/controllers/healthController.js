import { env } from '../config/env.js';

export function getHealth(_req, res) {
  res.json({
    status: 'ok',
    service: 'civiclens-api',
    environment: env.nodeEnv,
    supabaseConfigured: env.isSupabaseConfigured,
    timestamp: new Date().toISOString(),
  });
}
