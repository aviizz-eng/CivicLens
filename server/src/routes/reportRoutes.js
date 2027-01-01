import { Router } from 'express';
import {
  createReport,
  getAdminOverview,
  getMapReports,
  getTransparency,
  getReportPhoto,
  listMyReports,
  trackReport,
} from '../controllers/reportController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { uploadIssuePhoto } from '../middleware/upload.js';

const router = Router();

router.get('/reports/:id/photos/:kind', getReportPhoto);
router.get('/reports/transparency', getTransparency);
router.get('/reports/map', getMapReports);
router.get('/reports/track/:referenceCode', trackReport);
router.post('/reports', requireAuth, uploadIssuePhoto, createReport);
router.get('/reports/my', requireAuth, listMyReports);
router.get('/admin/overview', requireAuth, requireAdmin, getAdminOverview);

export default router;
