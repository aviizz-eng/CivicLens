import { ZodError } from 'zod';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} does not exist.`,
    },
  });
}

export function errorHandler(err, _req, res, _next) {
  if (['PT409', 'PT403'].includes(err.code)) {
    return res.status(Number(err.code.slice(2))).json({ error: { code: 'ORDER_STATE', message: err.message } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload.',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
  }

  // Handle common PostgreSQL error codes without leaking internal SQL details
  if (err?.code === '22P02') {
    return res.status(400).json({
      error: {
        code: 'INVALID_IDENTIFIER',
        message: 'One or more identifier parameters have an invalid format.',
      },
    });
  }

  if (err?.code === '23505') {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_CONFLICT',
        message: 'A conflicting record already exists.',
      },
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 && env.nodeEnv === 'production'
      ? 'Internal server error.'
      : err.message || 'Internal server error.';

  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }

  return res.status(statusCode).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message,
    },
  });
}
