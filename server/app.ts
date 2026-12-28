import express, { type ErrorRequestHandler, type Response } from 'express';
import type { ApiErrorBody } from '../shared/types.ts';
import { fieldErrors, newRequestSchema } from '../shared/validation.ts';
import type { Store } from './store.ts';

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
) {
  const body: ApiErrorBody = { error: { code, message, ...(fields && { fields }) } };
  res.status(status).json(body);
}

export function createApp(store: Store, clientDir?: string) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/agents', (_req, res) => {
    res.json({ agents: store.listAgents() });
  });

  app.get('/api/requests', (_req, res) => {
    res.json({ requests: store.listRequests() });
  });

  app.post('/api/requests', (req, res) => {
    if (!req.is('application/json')) {
      sendError(res, 415, 'unsupported_media_type', 'Send the request as application/json.');
      return;
    }
    const parsed = newRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'validation_failed', 'Some fields need attention.', fieldErrors(parsed.error));
      return;
    }
    res.status(201).json({ request: store.createRequest(parsed.data) });
  });

  app.post('/api/assignments/run', (_req, res) => {
    res.json(store.runAssignment());
  });

  app.use('/api', (req, res) => {
    sendError(res, 404, 'not_found', `No route for ${req.method} ${req.originalUrl}.`);
  });

  if (clientDir) app.use(express.static(clientDir));

  const onError: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') {
      return sendError(res, 400, 'malformed_json', 'The request body is not valid JSON.');
    }
    if (err.type === 'entity.too.large') {
      return sendError(res, 413, 'body_too_large', 'The request body is larger than 16 KB.');
    }
    if (err.status >= 400 && err.status < 500) {
      return sendError(res, err.status, 'bad_request', 'The request could not be read.');
    }
    console.error(err);
    sendError(res, 500, 'internal_error', 'Something went wrong on the server. Nothing was saved.');
  };
  app.use(onError);

  return app;
}
