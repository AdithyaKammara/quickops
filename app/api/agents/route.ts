import { getStore } from '../../../server/db.ts';
import { handle } from '../../../server/http.ts';

export const dynamic = 'force-dynamic';

export const GET = handle(() => Response.json({ agents: getStore().listAgents() }));
