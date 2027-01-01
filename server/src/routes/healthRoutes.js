import { readiness } from '../services/readiness.js';
import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';

const router = Router();

router.get('/', getHealth);

router.get('/ready', async (_req, res) => {
  const ready = await readiness();
  res.set('Cache-Control', 'no-store').status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable' });
});

export default router;
