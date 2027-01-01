import { compareRepair, redact } from '../services/visionReview.js';
import { supabaseAdmin } from '../config/supabase.js';
import { ISSUE_PHOTOS_BUCKET } from '../services/storageService.js';
import { Router } from 'express';
import {
  analyzePhoto,
  createComplaintDraft,
  getAiStatus,
} from '../controllers/aiController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { uploadIssuePhoto } from '../middleware/upload.js';

const router = Router();

router.get('/status', requireAuth, getAiStatus);
router.post('/analyze', requireAuth, uploadIssuePhoto, analyzePhoto);
router.post('/complaint', requireAuth, createComplaintDraft);



router.post('/redact', requireAuth, uploadIssuePhoto, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store').json(await redact(req.file.buffer));
  } catch {
    res.status(503).json({ error: { message: 'Privacy scan failed. Review the original photo before sharing.' } });
  }
});

router.post('/repair/:id', requireAuth, requireAdmin, uploadIssuePhoto, async (req, res) => {
  try {
    const { data } = await supabaseAdmin.from('reports').select('image_path')
      .eq('id', req.params.id).maybeSingle();
    if (!data?.image_path) return res.sendStatus(404);
    const original = await supabaseAdmin.storage.from(ISSUE_PHOTOS_BUCKET).download(data.image_path);
    res.json(await compareRepair(Buffer.from(await original.data.arrayBuffer()), req.file.buffer));
  } catch {
    res.status(503).json({ error: { message: 'Comparison unavailable. Review both photos manually.' } });
  }
});

export default router;
