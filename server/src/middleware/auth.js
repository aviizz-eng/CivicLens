import { supabaseAdmin } from '../config/supabase.js';

/**
 * Builds auth middlewares with optional dependency injection for unit testing.
 */
export function createAuthMiddleware({ adminClient = supabaseAdmin } = {}) {
  async function requireAuth(req, res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          error: {
            code: 'UNAUTHORIZED',
            message: 'Missing or invalid Authorization Bearer token.',
          },
        });
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        return res.status(401).json({
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication token is empty.',
          },
        });
      }

      if (!adminClient) {
        return res.status(503).json({
          error: {
            code: 'SUPABASE_NOT_CONFIGURED',
            message:
              'Supabase is not configured on the server yet. Add credentials to server/.env.',
          },
        });
      }

      const { data: userData, error: userError } = await adminClient.auth.getUser(token);
      if (userError || !userData?.user) {
        return res.status(401).json({
          error: {
            code: 'INVALID_TOKEN',
            message: 'Your session is invalid or expired. Please sign in again.',
          },
        });
      }

      const user = userData.user;
      let { data: profile, error: profileError } = await adminClient
        .from('profiles')
        .select('id, email, full_name, neighborhood, role, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) {
        return next(profileError);
      }

      // If a user signed up before schema.sql was executed, provision a safe citizen profile.
      if (!profile) {
        const { data: insertedProfile, error: insertError } = await adminClient
          .from('profiles')
          .upsert(
            {
              id: user.id,
              email: user.email || '',
              full_name: user.user_metadata?.full_name || '',
              role: 'citizen',
            },
            { onConflict: 'id' },
          )
          .select('id, email, full_name, neighborhood, role, created_at, updated_at')
          .single();

        if (insertError) {
          return next(insertError);
        }
        profile = insertedProfile;
      }

      req.user = user;
      req.profile = profile;
      req.accessToken = token;
      return next();
    } catch (error) {
      return next(error);
    }
  }

  function requireAdmin(req, res, next) {
    if (!req.profile || req.profile.role !== 'admin') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Administrator privileges are required to access this resource.',
        },
      });
    }
    return next();
  }

  return { requireAuth, requireAdmin };
}

export const { requireAuth, requireAdmin } = createAuthMiddleware();
