import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin as db } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { REPORT_CATEGORIES } from '../validators/reportValidators.js';

const router = Router();
const uuid = z.string().uuid();
const commentLimit = createRateLimiter({ max: 10, windowMs: 60000, skipInTest: false });

function endpoint(handler) {
  return async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      res.json(await handler(req));
    } catch (error) {
      next(error);
    }
  };
}

function checked({ error, data }) {
  if (error) throw error;
  return data;
}

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode, code: 'COMMUNITY_ERROR' });
}

async function findReport(id) {
  const row = checked(await db.from('reports').select('id,user_id,status')
    .eq('id', uuid.parse(id)).maybeSingle());
  if (!row) fail(404, 'This report is no longer available.');
  return row;
}

router.use(requireAuth);

const alertFields = 'latitude,longitude,radius_m,category';
router.get('/alerts', endpoint(async req => ({
  alert: checked(await db.from('neighborhood_alerts').select(alertFields)
    .eq('user_id', req.user.id).maybeSingle()),
})));

router.put('/alerts', endpoint(async req => {
  const settings = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    radius_m: z.number().refine(n => [500, 1000, 2000, 5000].includes(n)),
    category: z.enum(REPORT_CATEGORIES).nullable(),
  }).strict().parse(req.body);
  return { alert: checked(await db.from('neighborhood_alerts')
    .upsert({ ...settings, user_id: req.user.id }).select(alertFields).single()) };
}));

router.delete('/alerts', endpoint(async req => {
  checked(await db.from('neighborhood_alerts').delete().eq('user_id', req.user.id));
  return { alert: null };
}));

router.get('/impact', endpoint(async req =>
  checked(await db.rpc('citizen_impact', { p_user: req.user.id }))
));

router.get('/nearby', endpoint(async req => {
  const { latitude, longitude, category } = z.object({
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    category: z.enum(REPORT_CATEGORIES),
  }).parse(req.query);
  return { reports: checked(await db.rpc('nearby_reports', {
    p_lat: latitude, p_lng: longitude, p_category: category,
  })) };
}));

router.get('/notifications', endpoint(async req => {
  const rows = await db.from('report_notifications')
    .select('id,reference_code,title,status,created_at,read_at')
    .eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(30);
  return { notifications: checked(rows) };
}));

router.patch('/notifications', endpoint(async req => {
  const { ids } = z.object({ ids: z.array(uuid).min(1).max(30) }).parse(req.body);
  checked(await db.from('report_notifications').update({ read_at: new Date().toISOString() })
    .eq('user_id', req.user.id).in('id', ids).is('read_at', null));
  return { ok: true };
}));

async function votes(id, userId) {
  const [total, mine] = await Promise.all([
    db.from('report_votes').select('*', { count: 'exact', head: true }).eq('report_id', id),
    db.from('report_votes').select('user_id').eq('report_id', id).eq('user_id', userId).maybeSingle(),
  ]);
  checked(total);
  return { votes: total.count, voted: Boolean(checked(mine)) };
}

router.get('/:id', endpoint(async req => {
  const report = await findReport(req.params.id);
  const page = z.coerce.number().int().min(1).max(100000).default(1).parse(req.query.page);
  const owner = report.user_id === req.user.id;
  const admin = req.profile.role === 'admin';
  const [support, comments, feedback] = await Promise.all([
    votes(report.id, req.user.id),
    db.from('report_comments').select('id,user_id,body,created_at', { count: 'exact' })
      .eq('report_id', report.id).order('created_at', { ascending: false }).order('id')
      .range(10 * (page - 1), 10 * page - 1),
    owner || admin ? db.from('report_feedback').select('rating,note')
      .eq('report_id', report.id).maybeSingle() : null,
  ]);
  return {
    version: owner && report.status === 'Awaiting Confirmation'
      ? checked(await db.from('work_orders').select('updated_at').eq('report_id', report.id).single()).updated_at : null,
    ...support, owner, status: report.status, feedback: feedback && checked(feedback),
    comments: checked(comments).map(({ user_id, ...comment }) => ({
      ...comment, mine: user_id === req.user.id, reporter: user_id === report.user_id,
      canRemove: user_id === req.user.id || admin,
    })),
    totalComments: comments.count,
  };
}));

router.put('/:id/vote', endpoint(async req => {
  const { voted } = z.object({ voted: z.boolean() }).parse(req.body);
  const report = await findReport(req.params.id);
  const key = { report_id: report.id, user_id: req.user.id };
  if (voted) {
    if (['Resolved', 'Rejected'].includes(report.status)) fail(409, 'This issue has closed.');
    checked(await db.from('report_votes').upsert(key, { ignoreDuplicates: true }));
  } else {
    checked(await db.from('report_votes').delete().match(key));
  }
  return votes(report.id, req.user.id);
}));

router.post('/:id/comments', commentLimit, endpoint(async req => {
  const { body } = z.object({ body: z.string().trim().min(1).max(1000) }).parse(req.body);
  const report = await findReport(req.params.id);
  return checked(await db.from('report_comments').insert({
    report_id: report.id, user_id: req.user.id, body,
  }).select('id').single());
}));

router.delete('/:id/comments/:commentId', endpoint(async req => {
  let query = db.from('report_comments').delete().eq('id', uuid.parse(req.params.commentId))
    .eq('report_id', uuid.parse(req.params.id));
  if (req.profile.role !== 'admin') query = query.eq('user_id', req.user.id);
  if (!checked(await query.select('id').maybeSingle())) fail(404, 'Comment unavailable.');
  return { ok: true };
}));

router.put('/:id/feedback', endpoint(async req => {
  const { rating, note } = z.object({
    rating: z.number().int().min(1).max(5), note: z.string().trim().max(500).default(''),
  }).parse(req.body);
  const saved = checked(await db.rpc('rate_resolution', {
    p_id: uuid.parse(req.params.id), p_user: req.user.id, p_rating: rating, p_note: note,
  }));
  if (!saved) fail(403, 'Only the person who reported a resolved issue can rate the repair.');
  return { rating, note };
}));

export default router;
