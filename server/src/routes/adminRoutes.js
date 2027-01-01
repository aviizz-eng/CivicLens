import { Router } from 'express';
import {
  getAdminDuplicates,
  getAdminIntelligence,
  getAdminReports,
  patchAdminReportStatus,
} from '../controllers/adminController.js';
import { uploadIssuePhoto } from '../middleware/upload.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/reports', getAdminReports);
router.patch('/reports/:id/status', (req, res, next) => {
  if (!req.is('multipart/form-data')) return next();
  return uploadIssuePhoto(req, res, next);
}, patchAdminReportStatus);
router.get('/duplicates', getAdminDuplicates);
router.get('/intelligence', getAdminIntelligence);

export default router;
