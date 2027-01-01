import { createSupabaseUserClient } from '../config/supabase.js';
import { updateProfileSchema } from '../validators/authValidators.js';

export function getCurrentUser(req, res) {
  res.json({
    user: {
      id: req.user.id,
      email: req.user.email,
    },
    profile: req.profile,
  });
}

export async function updateCurrentProfile(req, res, next) {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const userClient = createSupabaseUserClient(req.accessToken);

    if (!userClient) {
      return res.status(503).json({
        error: {
          code: 'SUPABASE_NOT_CONFIGURED',
          message: 'Supabase is not configured on the server.',
        },
      });
    }

    const { data, error } = await userClient
      .from('profiles')
      .update({
        full_name: parsed.full_name,
        neighborhood: parsed.neighborhood,
      })
      .eq('id', req.user.id)
      .select('id, email, full_name, neighborhood, role, created_at, updated_at')
      .single();

    if (error) {
      return next(error);
    }

    return res.json({ profile: data });
  } catch (error) {
    return next(error);
  }
}
