import dotenv from 'dotenv';

dotenv.config();

function isPlaceholder(value) {
  if (!value) return true;
  return (
    value.includes('your-project-id') ||
    value.includes('your-public-supabase') ||
    value.includes('your-private-service-role')
  );
}

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY?.trim() || '';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  supabaseUrl,
  supabaseAnonKey,
  supabaseServiceRoleKey,
  isSupabaseConfigured:
    !isPlaceholder(supabaseUrl) &&
    !isPlaceholder(supabaseAnonKey) &&
    !isPlaceholder(supabaseServiceRoleKey),
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434').replace(
    /\/$/,
    '',
  ),
  ollamaVisionModel: process.env.OLLAMA_VISION_MODEL?.trim() || 'qwen2.5vl:3b',
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS) || 45000,
};
