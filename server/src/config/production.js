export function validateProduction(config) {
  function validUrl(value, originOnly = false) {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' && !u.username && !u.password &&
        !u.search && !u.hash && (!originOnly || u.origin === value) &&
        !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    } catch {
      return false;
    }
  }
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('Invalid PORT');
  if (!config.clientOrigin.split(',').every(s => validUrl(s.trim(), true))) {
    throw new Error('CLIENT_ORIGIN requires exact HTTPS frontend origins without trailing slashes');
  }
  if (!config.isSupabaseConfigured || !validUrl(config.supabaseUrl)) {
    throw new Error('Set the production Supabase HTTPS URL and both keys');
  }
  if (config.supabaseAnonKey === config.supabaseServiceRoleKey || config.supabaseAnonKey.startsWith('sb_secret_')) {
    throw new Error('Check the Supabase public and private key assignments');
  }
}
