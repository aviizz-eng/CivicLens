import operationsRoutes from './routes/operationsRoutes.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import adminRoutes from './routes/adminRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import authRoutes from './routes/authRoutes.js';
import communityRoutes from './routes/communityRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import reportRoutes from './routes/reportRoutes.js';

function parseAllowedOrigins(originConfig) {
  return String(originConfig || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function createApp({ authMiddlewareOverride } = {}) {
  const app = express();
  const allowedOrigins = parseAllowedOrigins(env.clientOrigin);

  // Required behind reverse proxies (e.g., Render) so req.ip reflects the client IP.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const err = new Error('Origin not allowed by CORS policy.');
        err.statusCode = 403;
        err.code = 'CORS_FORBIDDEN';
        return callback(err);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'production' ? ':method :status :response-time ms' : 'dev'));
  }

  const generalLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 120,
  });
  const heavyLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 20,
    message: 'Too many upload or AI requests. Please wait a minute before trying again.',
  });

  app.use('/api/health', healthRoutes);
  app.use('/api', generalLimiter);

  if (authMiddlewareOverride) {
    app.get('/api/test/me', authMiddlewareOverride.requireAuth, (req, res) => {
      res.json({ user: req.user, profile: req.profile });
    });
    app.get(
      '/api/test/admin',
      authMiddlewareOverride.requireAuth,
      authMiddlewareOverride.requireAdmin,
      (_req, res) => {
        res.json({ ok: true, role: 'admin' });
      },
    );
  }

  app.use(['/api/ai/analyze', '/api/ai/redact', '/api/ai/repair'], heavyLimiter);
  app.post('/api/reports', heavyLimiter);

  app.use('/api/ai', aiRoutes);
  app.use('/api/auth', authRoutes);
  app.post('/api/operations/:id/finish', heavyLimiter);
  app.use('/api/operations', operationsRoutes);
  app.use('/api/community', communityRoutes);
  app.patch('/api/admin/reports/:id/status', heavyLimiter);
  app.use('/api/admin', adminRoutes);
  app.use('/api', reportRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
