import { getStore } from '../../../server/db.ts';
import { handle, HttpError, readJson } from '../../../server/http.ts';
import { fieldErrors, newRequestSchema } from '../../../shared/validation.ts';

export const dynamic = 'force-dynamic';

export const GET = handle(() => Response.json({ requests: getStore().listRequests() }));

export const POST = handle(async (request) => {
  const parsed = newRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    throw new HttpError(400, 'validation_failed', 'Some fields need attention.', fieldErrors(parsed.error));
  }
  return Response.json({ request: getStore().createRequest(parsed.data) }, { status: 201 });
});
