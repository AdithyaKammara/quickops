import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as unknownRoute from '../app/api/[...path]/route.ts';
import * as agentsRoute from '../app/api/agents/route.ts';
import * as runRoute from '../app/api/assignments/run/route.ts';
import * as requestsRoute from '../app/api/requests/route.ts';
import { closeStore } from '../server/db.ts';

const valid = { title: 'Rotate API keys', priority: 1, skill: 'api', effortPoints: 1 };

let dir: string;

/** Calls a real route handler and returns its status and JSON body. */
async function call(handler: (request: Request) => Promise<Response>, init?: RequestInit) {
  const response = await handler(new Request('http://localhost/api/test', init));
  return { status: response.status, body: await response.json() };
}

const run = () => call(runRoute.POST, { method: 'POST' });
const send = (body: string, type = 'application/json') =>
  call(requestsRoute.POST, { method: 'POST', headers: { 'Content-Type': type }, body });
const create = (body: object) => send(JSON.stringify(body));

const snapshot = async () => ({
  agents: (await call(agentsRoute.GET)).body.agents,
  requests: (await call(requestsRoute.GET)).body.requests,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'quickops-'));
  vi.stubEnv('DATABASE_PATH', join(dir, 'test.db'));
});

afterEach(() => {
  closeStore();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe('first run', () => {
  it('loads the supplied agents and requests, all unassigned', async () => {
    const { agents, requests } = await snapshot();
    expect(agents.map((a: { id: string }) => a.id)).toEqual(['A1', 'A2', 'A3']);
    expect(agents[1]).toMatchObject({ name: 'Dev', skills: ['api', 'data'], capacity: 5, remainingCapacity: 5 });
    expect(requests).toHaveLength(9);
    for (const r of requests) {
      expect(r).toMatchObject({ assignedAgentId: null, unassignedReason: null });
    }
  });
});

describe('POST /api/assignments/run', () => {
  it('produces the expected result for the seed data', async () => {
    const res = await run();
    expect(res.status).toBe(200);
    // Worked out by hand from the brief. R109 is the tie: Dev and Mira both have 1 point left.
    expect(res.body).toEqual({
      assignedCount: 6,
      assigned: [
        { requestId: 'R101', agentId: 'A2' },
        { requestId: 'R103', agentId: 'A3' },
        { requestId: 'R102', agentId: 'A1' },
        { requestId: 'R107', agentId: 'A1' },
        { requestId: 'R104', agentId: 'A2' },
        { requestId: 'R109', agentId: 'A2' },
      ],
      unassignedIds: ['R105', 'R106', 'R108'],
      unassigned: [
        { requestId: 'R105', reason: 'no_matching_skill' },
        { requestId: 'R106', reason: 'no_capacity' },
        { requestId: 'R108', reason: 'no_capacity' },
      ],
    });

    const { agents } = await snapshot();
    expect(agents.map((a: { remainingCapacity: number }) => a.remainingCapacity)).toEqual([0, 0, 1]);
  });

  it('changes nothing on a second run', async () => {
    await run();
    const before = await snapshot();
    const second = await run();
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ assignedCount: 0, assigned: [], unassignedIds: ['R105', 'R106', 'R108'] });
    expect(await snapshot()).toEqual(before);
  });

  it('assigns a request added later without touching earlier assignments', async () => {
    await run();
    const before = await snapshot();
    const { status, body } = await create({ ...valid, skill: 'ui' });
    expect(status).toBe(201);
    const second = await run();
    expect(second.body.assigned).toEqual([{ requestId: body.request.id, agentId: 'A3' }]);
    const after = await snapshot();
    expect(after.requests.filter((r: { id: string }) => r.id !== body.request.id)).toEqual(before.requests);
  });
});

describe('persistence', () => {
  it('keeps new requests, assignments and reasons after a restart, without reseeding', async () => {
    expect((await create(valid)).status).toBe(201);
    await run();
    const before = await snapshot();
    expect(before.requests).toHaveLength(10);
    closeStore();
    expect(await snapshot()).toEqual(before);
  });
});

describe('POST /api/requests', () => {
  it('creates an unassigned request with a server-generated ID and timestamp', async () => {
    const started = Date.now();
    const first = await create({ ...valid, title: '  Rotate API keys  ' });
    expect(first.status).toBe(201);
    const second = await create(valid);
    expect(second.status).toBe(201);
    expect(first.body.request).toMatchObject({
      ...valid,
      id: 'R110',
      assignedAgentId: null,
      unassignedReason: null,
    });
    expect(Date.parse(first.body.request.createdAt)).toBeGreaterThanOrEqual(started);
    expect(second.body.request.id).toBe('R111');
  });

  it.each([
    ['3 characters', 'abc'],
    ['120 characters', 'x'.repeat(120)],
  ])('accepts a title of %s', async (_label, title) => {
    expect((await create({ ...valid, title })).status).toBe(201);
  });

  it.each([
    ['title', 'too short', { title: 'ab' }],
    ['title', 'only spaces', { title: '     ' }],
    ['title', 'too long', { title: 'x'.repeat(121) }],
    ['title', 'missing', { title: undefined }],
    ['priority', 'out of range', { priority: 4 }],
    ['priority', 'a numeric string', { priority: '1' }],
    ['skill', 'unknown', { skill: 'design' }],
    ['effortPoints', 'zero', { effortPoints: 0 }],
    ['effortPoints', 'above five', { effortPoints: 6 }],
    ['effortPoints', 'fractional', { effortPoints: 1.5 }],
    ['id', 'set by the client', { id: 'R1' }],
    ['assignedAgentId', 'set by the client', { assignedAgentId: 'A1' }],
  ])('rejects %s when it is %s', async (field, _label, change) => {
    const res = await create({ ...valid, ...change });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect((await snapshot()).requests).toHaveLength(9);
  });

  it('reports every invalid field at once', async () => {
    const res = await create({});
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['effortPoints', 'priority', 'skill', 'title']);
  });

  it.each([
    ['broken JSON', 'application/json', '{"title":', 400, 'malformed_json'],
    ['a JSON array', 'application/json', '[]', 400, 'validation_failed'],
    ['plain text', 'text/plain', 'hello', 415, 'unsupported_media_type'],
    ['an oversized body', 'application/json', JSON.stringify({ title: 'x'.repeat(20_000) }), 413, 'body_too_large'],
  ])('returns a JSON error for %s', async (_label, type, body, status, code) => {
    const res = await send(body, type);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });
});

it('returns a JSON 404 for unknown API routes', async () => {
  const res = await call(unknownRoute.GET);
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});
