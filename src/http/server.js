import express from 'express';
import { resolveRequestId } from '../observability/correlation.js';

const UNLOGGED_ROUTES = new Set(['/health', '/metrics']);

function logRequests(logger) {
  return (req, res, next) => {
    const startedAt = performance.now();
    res.once('close', () => {
      const route = req.route?.path ?? 'unmatched';
      if (!UNLOGGED_ROUTES.has(route)) {
        logger.info('Petición atendida', {
          requestId: res.locals.requestId,
          method: req.method,
          route,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - startedAt),
        });
      }
    });
    next();
  };
}

function sendProblem(req, res, { status, title, detail, code }) {
  res.status(status).type('application/problem+json').send(JSON.stringify({
    type: 'about:blank',
    title,
    status,
    detail,
    instance: req.path,
    code,
    requestId: res.locals.requestId,
    errors: [],
  }));
}

export function createHttpApp({ registry, logger }) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.locals.requestId = resolveRequestId(req.get('X-Request-Id'));
    res.set('X-Request-Id', res.locals.requestId);
    next();
  });
  app.use(logRequests(logger));

  app.get('/health', (req, res) => {
    res.json({ status: 'UP' });
  });

  app.get('/metrics', async (req, res) => {
    const body = await registry.metrics();
    res.set('Content-Type', registry.contentType).end(body);
  });

  app.use((req, res) => {
    sendProblem(req, res, {
      status: 404,
      title: 'No encontrado',
      detail: 'El recurso que pides no existe.',
      code: 'NOT_FOUND',
    });
  });

  app.use((error, req, res, _next) => {
    logger.error('Falló una petición HTTP', {
      requestId: res.locals.requestId,
      reason: error.message,
    });
    sendProblem(req, res, {
      status: 500,
      title: 'Error interno del servidor',
      detail: 'No pudimos atender tu petición.',
      code: 'INTERNAL_ERROR',
    });
  });

  return app;
}
