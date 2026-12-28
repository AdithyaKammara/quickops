import { getStore } from '../../../../server/db.ts';
import { handle } from '../../../../server/http.ts';

export const POST = handle(() => Response.json(getStore().runAssignment()));
