import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

/**
 * Privileged server-only Supabase client using the service_role key.
 * NEVER import or expose this in frontend code.
 */
export const supabaseAdmin = env.isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

/**
 * Creates a request-scoped Supabase client carrying the user's JWT so
 * PostgreSQL Row Level Security (RLS) policies enforce ownership at the DB layer.
 */
export function createSupabaseUserClient(accessToken) {
  if (!env.isSupabaseConfigured) {
    return null;
  }

  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
