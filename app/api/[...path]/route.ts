import { handle, HttpError } from '../../../server/http.ts';

/** Unknown API routes answer with the same JSON error shape instead of an HTML page. */
const notFound = handle((request) => {
  throw new HttpError(404, 'not_found', `No route for ${request.method} ${new URL(request.url).pathname}.`);
});

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
