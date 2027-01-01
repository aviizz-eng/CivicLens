import { supabaseAdmin } from '../config/supabase.js';

// Read only metadata. Never return project details or provider errors to callers.
export async function checkDependencies(db = supabaseAdmin) {
  if (!db) return false;
  const signal = AbortSignal.timeout(5000);
  const results = await Promise.all([
    db.from('reports').select('id,status,duplicate_of_id,resolution_image_path').limit(0).abortSignal(signal),
    db.from('neighborhood_alerts').select('user_id,radius_m').limit(0).abortSignal(signal),
    db.from('work_orders').select('report_id,stage').limit(0).abortSignal(signal),
  ]);
  return results.every(result => !result.error);
}

let pending;
export function readiness() {
  if (!pending) {
    pending = checkDependencies().catch(() => false);
    setTimeout(() => { pending = undefined; }, 10000).unref();
  }
  return pending;
}
