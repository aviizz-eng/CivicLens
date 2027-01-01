import { Router } from 'express';
import { getCurrentUser, updateCurrentProfile } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/me', requireAuth, getCurrentUser);
router.patch('/profile', requireAuth, updateCurrentProfile);

export default router;
