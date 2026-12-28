import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { openStore, type Store } from '../server/store.ts';

const SEED = join(import.meta.dirname, '../seed.json');
const valid = { title: 'Rotate API keys', priority: 1, skill: 'api', effortPoints: 1 };

let dir: string;
let store: Store;
let api: ReturnType<typeof request>;

function start() {
  store = openStore(join(dir, 'test.db'), SEED);
  api = request(createApp(store));
}

function restart() {
  store.close();
  start();
}

const snapshot = async () => ({
  agents: (await api.get('/api/agents')).body.agents,
  requests: (await api.get('/api/requests')).body.requests,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'quickops-'));
  start();
});

afterEach(() => {
  store.close();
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
    const res = await api.post('/api/assignments/run').expect(200);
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
    await api.post('/api/assignments/run');
    const before = await snapshot();
    const second = await api.post('/api/assignments/run').expect(200);
    expect(second.body).toMatchObject({ assignedCount: 0, assigned: [], unassignedIds: ['R105', 'R106', 'R108'] });
    expect(await snapshot()).toEqual(before);
  });

  it('assigns a request added later without touching earlier assignments', async () => {
    await api.post('/api/assignments/run');
    const before = await snapshot();
    const { body } = await api.post('/api/requests').send({ ...valid, skill: 'ui' }).expect(201);
    const run = await api.post('/api/assignments/run');
    expect(run.body.assigned).toEqual([{ requestId: body.request.id, agentId: 'A3' }]);
    const after = await snapshot();
    expect(after.requests.filter((r: { id: string }) => r.id !== body.request.id)).toEqual(before.requests);
  });
});

describe('persistence', () => {
  it('keeps new requests, assignments and reasons after a restart, without reseeding', async () => {
    await api.post('/api/requests').send(valid).expect(201);
    await api.post('/api/assignments/run');
    const before = await snapshot();
    expect(before.requests).toHaveLength(10);
    restart();
    expect(await snapshot()).toEqual(before);
  });
});

describe('POST /api/requests', () => {
  it('creates an unassigned request with a server-generated ID and timestamp', async () => {
    const started = Date.now();
    const first = await api.post('/api/requests').send({ ...valid, title: '  Rotate API keys  ' }).expect(201);
    const second = await api.post('/api/requests').send(valid).expect(201);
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
    await api.post('/api/requests').send({ ...valid, title }).expect(201);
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
    const res = await api.post('/api/requests').send({ ...valid, ...change }).expect(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect((await snapshot()).requests).toHaveLength(9);
  });

  it('reports every invalid field at once', async () => {
    const res = await api.post('/api/requests').send({}).expect(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['effortPoints', 'priority', 'skill', 'title']);
  });

  it.each([
    ['broken JSON', 'application/json', '{"title":', 400, 'malformed_json'],
    ['a JSON array', 'application/json', '[]', 400, 'validation_failed'],
    ['plain text', 'text/plain', 'hello', 415, 'unsupported_media_type'],
    ['an oversized body', 'application/json', JSON.stringify({ title: 'x'.repeat(20_000) }), 413, 'body_too_large'],
  ])('returns a JSON error for %s', async (_label, type, body, status, code) => {
    const res = await api.post('/api/requests').set('Content-Type', type).send(body);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });
});

it('returns a JSON 404 for unknown API routes', async () => {
  const res = await api.get('/api/nope').expect(404);
  expect(res.body.error.code).toBe('not_found');
});
