import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

function isPlaceholder(value) {
  if (!value) return true;
  return (
    value.includes('your-project-id') ||
    value.includes('your-public-supabase')
  );
}

export const isSupabaseConfigured =
  !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseAnonKey);

// Supabase may return to the site root instead of the requested path.
// Route recovery before the SDK consumes the URL fragment.
if (new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery') {
  window.history.replaceState(null, '', '/reset-password' + window.location.hash);
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
