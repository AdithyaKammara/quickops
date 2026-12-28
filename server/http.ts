import type { ApiErrorBody } from '../shared/types.ts';

const MAX_BODY_BYTES = 16 * 1024;

/** An error that is safe to show to the caller. Anything else becomes a plain 500. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function errorResponse({ status, code, message, fields }: HttpError): Response {
  const body: ApiErrorBody = { error: { code, message, ...(fields && { fields }) } };
  return Response.json(body, { status });
}

/** Wraps a route handler so that every failure is returned in the same JSON shape. */
export function handle(handler: (request: Request) => Response | Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    try {
      return await handler(request);
    } catch (error) {
      if (error instanceof HttpError) return errorResponse(error);
      console.error(error);
      return errorResponse(
        new HttpError(500, 'internal_error', 'Something went wrong on the server. Nothing was saved.'),
      );
    }
  };
}

export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') {
    throw new HttpError(415, 'unsupported_media_type', 'Send the request as application/json.');
  }

  // Counted while reading, so an oversized body is never held in memory.
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, 'body_too_large', 'The request body is larger than 16 KB.');
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'malformed_json', 'The request body is not valid JSON.');
  }
}
