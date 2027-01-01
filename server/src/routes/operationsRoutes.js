import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin as db } from '../config/supabase.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { uploadIssuePhoto } from '../middleware/upload.js';
import { invalidateAdminIndex } from '../services/adminService.js';
import { uploadIssuePhotoToStorage, removeIssuePhotoFromStorage } from '../services/storageService.js';

const departments = ['Road maintenance', 'Water supply', 'Solid waste management',
  'Drainage', 'Street lighting', 'General civic services'];
const router = Router();
router.use(requireAuth);
function checked({ data, error }) {
  if (error) throw error;
  return data;
}
function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode, code: 'WORK_ORDER' });
}
function handle(fn) {
  return async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store').json(await fn(req));
    } catch (err) { next(err); }
  };
}

export async function escalate() {
  checked(await db.rpc('escalate_orders'));
}

async function allRows(query) {
  const rows = [];
  for (;;) {
    const batch = checked(await query().range(rows.length, rows.length + 499));
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

router.get('/performance', requireAdmin, handle(async req => {
  const days = Number(z.enum(['7', '30', '90', '0']).default('30').parse(req.query.days));
  const rows = checked(await db.rpc('department_performance', { p_days: days }));
  return { days, rows };
}));

router.get('/', handle(async req => {
  const admin = req.profile.role === 'admin';
  if (!admin && req.profile.role !== 'worker') fail(403, 'Staff access required.');
  await escalate();
  const staff = await allRows(() => {
    const q = db.from('field_staff').select('user_id,department,profile:profiles(full_name,email)').order('user_id');
    return admin ? q : q.eq('user_id', req.user.id);
  });
  const fields = 'id,reference_code,title,category,status,severity,location_label,latitude,longitude,description,updated_at,events:report_status_history(note,created_at)';
  const reports = await allRows(() => {
    const q = db.from('reports')
      .select(fields + ',order:work_orders' + (admin ? '' : '!inner') + '(department,worker_id,stage,due_at,escalation,updated_at)')
      .order('id');
    return admin ? q.not('status','in','(Resolved,Rejected)') : q.eq('order.worker_id', req.user.id).neq('order.stage','Closed');
  });
  return { departments, staff, reports: reports.map(({ events, ...row }) => ({
    ...row, latestNote: events.sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]?.note,
  })) };
}));

router.put('/staff', requireAdmin, handle(async req => {
  const { email, department } = z.object({
    email: z.string().trim().email().max(254), department: z.enum(departments).nullable(),
  }).parse(req.body);
  const profile = checked(await db.from('profiles').select('id').eq('email', email.toLowerCase()).maybeSingle());
  if (!profile) fail(404, 'No registered account with that email.');
  const { user } = checked(await db.auth.admin.getUserById(profile.id));
  if (user.email?.toLowerCase() !== email.toLowerCase() || !user.email_confirmed_at) {
    fail(409, 'Use the verified account email.');
  }
  const changed = checked(await db.rpc('staff_member', { p_id: profile.id, p_team: department }));
  if (!changed) fail(409, 'Administrators and workers with open jobs cannot change teams.');
  return { ok: true };
}));

const version = z.string().datetime({ offset: true });
const commands = {
  assign: z.object({ worker: z.string().uuid(), due: version, version: version.nullable() }),
  start: z.object({ version }),
  finish: z.object({ version, note: z.string().trim().min(3).max(500) }),
  confirm: z.object({ version }),
  return: z.object({ version, note: z.string().trim().min(3).max(500) }),
};

router.post('/:id/:action', (req, res, next) => {
  if (req.params.action !== 'finish') return next();
  if (req.profile.role !== 'worker') return res.sendStatus(403);
  return uploadIssuePhoto(req, res, next);
}, handle(async req => {
  const action = z.enum(Object.keys(commands)).parse(req.params.action);
  const id = z.string().uuid().parse(req.params.id);
  const input = commands[action].parse(req.body);
  const path = req.file ? await uploadIssuePhotoToStorage({
    userId: req.user.id, buffer: req.file.buffer, ...req.detectedImage,
  }) : null;
  const { data, error } = await db.rpc('change_order', {
    p_report: id, p_actor: req.user.id, p_action: action,
    p_note: input.note || '', p_worker: input.worker ?? null,
    p_due: input.due ?? null, p_photo: path, p_expected: input.version,
  });
  if (error || !data) {
    if (path) await removeIssuePhotoFromStorage(path);
    if (error) throw error;
    fail(404, 'Report unavailable.');
  }
  invalidateAdminIndex();
  if (data.obsolete_photo) await removeIssuePhotoFromStorage(data.obsolete_photo);
  return { status: data.status };
}));

export default router;
