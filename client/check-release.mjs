import { loadEnv } from 'vite';
const config = loadEnv('production', process.cwd(), 'VITE_');
for (const name of ['VITE_API_BASE_URL', 'VITE_SUPABASE_URL']) {
  const url = URL.parse(config[name]);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
    ['localhost','127.0.0.1','[::1]'].includes(url.hostname) ||
    (name === 'VITE_API_BASE_URL' && !url.pathname.replace(/\/$/, '').endsWith('/api'))) {
    throw new Error('Invalid deployment URL for ' + name);
  }
}
const key = config.VITE_SUPABASE_ANON_KEY || '';
function publicKey() {
  if (key.startsWith('sb_publishable_')) return key.length > 20;
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role === 'anon';
  } catch {
    return false;
  }
}
if (!publicKey() || Object.keys(config).some(k => /SECRET|SERVICE_ROLE|PASSWORD|PRIVATE_KEY/i.test(k))) {
  throw new Error('Use only public client configuration and a Supabase publishable or anon key.');
}
