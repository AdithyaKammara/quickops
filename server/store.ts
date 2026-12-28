import Database from 'better-sqlite3';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { compareRequests } from '../shared/ordering.ts';
import {
  SKILLS,
  type Agent,
  type AgentWithLoad,
  type OpsRequest,
  type RunSummary,
  type Skill,
} from '../shared/types.ts';
import { newRequestSchema, type NewRequest } from '../shared/validation.ts';
import { planAssignments } from './assignment.ts';

const SCHEMA = `
  CREATE TABLE agents (
    id       TEXT PRIMARY KEY,
    name     TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 0)
  ) STRICT;

  CREATE TABLE agent_skills (
    agent_id TEXT NOT NULL REFERENCES agents(id),
    skill    TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
    PRIMARY KEY (agent_id, skill)
  ) STRICT;

  CREATE TABLE requests (
    id                TEXT PRIMARY KEY,
    title             TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
    priority          INTEGER NOT NULL CHECK (priority IN (1, 2, 3)),
    skill             TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
    effort_points     INTEGER NOT NULL CHECK (effort_points BETWEEN 1 AND 5),
    created_at        TEXT NOT NULL,
    assigned_agent_id TEXT REFERENCES agents(id),
    unassigned_reason TEXT CHECK (unassigned_reason IN ('no_matching_skill', 'no_capacity')),
    CHECK (assigned_agent_id IS NULL OR unassigned_reason IS NULL)
  ) STRICT;
`;

const seedSchema = z.object({
  agents: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      skills: z.array(z.enum(SKILLS)),
      capacity: z.int().min(0),
    }),
  ),
  requests: z.array(
    newRequestSchema.extend({
      id: z.string().regex(/^R\d+$/),
      createdAt: z.iso.datetime({ offset: true }),
    }),
  ),
});

const REQUEST_COLUMNS = `
  id, title, priority, skill,
  effort_points     AS effortPoints,
  created_at        AS createdAt,
  assigned_agent_id AS assignedAgentId,
  unassigned_reason AS unassignedReason
`;

export type Store = ReturnType<typeof openStore>;

/** Opens the database, creating and seeding it only if it does not exist yet. */
export function openStore(databasePath: string, seedPath: string) {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const insertRequest = () =>
    db.prepare(`
      INSERT INTO requests (id, title, priority, skill, effort_points, created_at)
      VALUES (@id, @title, @priority, @skill, @effortPoints, @createdAt)
    `);

  // Schema, seed rows and version marker commit together: a crash part-way
  // leaves an empty database that the next start initialises cleanly.
  db.transaction(() => {
    if (db.pragma('user_version', { simple: true }) !== 0) return;
    const seed = seedSchema.parse(JSON.parse(readFileSync(seedPath, 'utf8')));
    db.exec(SCHEMA);
    const addAgent = db.prepare('INSERT INTO agents (id, name, capacity) VALUES (?, ?, ?)');
    const addSkill = db.prepare('INSERT INTO agent_skills (agent_id, skill) VALUES (?, ?)');
    for (const agent of seed.agents) {
      addAgent.run(agent.id, agent.name, agent.capacity);
      for (const skill of agent.skills) addSkill.run(agent.id, skill);
    }
    const addRequest = insertRequest();
    for (const request of seed.requests) {
      addRequest.run({ ...request, createdAt: new Date(request.createdAt).toISOString() });
    }
    db.pragma('user_version = 1');
  }).immediate();

  function listAgentRows(): Agent[] {
    const rows = db.prepare('SELECT id, name, capacity FROM agents').all() as Omit<Agent, 'skills'>[];
    const skills = db
      .prepare('SELECT agent_id AS agentId, skill FROM agent_skills ORDER BY skill')
      .all() as { agentId: string; skill: Skill }[];
    return rows.map((row) => ({
      ...row,
      skills: skills.filter((s) => s.agentId === row.id).map((s) => s.skill),
    }));
  }

  /** All requests, in the order an assignment run would process them. */
  function listRequests(): OpsRequest[] {
    const rows = db.prepare(`SELECT ${REQUEST_COLUMNS} FROM requests`).all() as OpsRequest[];
    return rows.sort(compareRequests);
  }

  /** Workload is derived from the assignments, never stored, so it cannot drift. */
  function listAgents(): AgentWithLoad[] {
    const requests = listRequests();
    return listAgentRows().map((agent) => {
      const mine = requests.filter((request) => request.assignedAgentId === agent.id);
      const assignedPoints = mine.reduce((sum, request) => sum + request.effortPoints, 0);
      return {
        ...agent,
        assignedPoints,
        remainingCapacity: agent.capacity - assignedPoints,
        assignedRequestIds: mine.map((request) => request.id),
      };
    });
  }

  const createRequest = db.transaction((input: NewRequest): OpsRequest => {
    const next = db
      .prepare('SELECT COALESCE(MAX(CAST(SUBSTR(id, 2) AS INTEGER)), 100) + 1 FROM requests')
      .pluck()
      .get() as number;
    const request = { ...input, id: `R${next}`, createdAt: new Date().toISOString() };
    insertRequest().run(request);
    return { ...request, assignedAgentId: null, unassignedReason: null };
  });

  const runAssignment = db.transaction((): RunSummary => {
    const decisions = planAssignments(listAgentRows(), listRequests());
    const save = db.prepare(`
      UPDATE requests SET assigned_agent_id = @agentId, unassigned_reason = @reason
      WHERE id = @requestId AND assigned_agent_id IS NULL
    `);
    const assigned: RunSummary['assigned'] = [];
    const unassigned: RunSummary['unassigned'] = [];
    for (const decision of decisions) {
      save.run(decision);
      const { requestId, agentId, reason } = decision;
      if (agentId !== null) assigned.push({ requestId, agentId });
      else unassigned.push({ requestId, reason });
    }
    return {
      assignedCount: assigned.length,
      assigned,
      unassignedIds: unassigned.map((u) => u.requestId),
      unassigned,
    };
  });

  return {
    listAgents,
    listRequests,
    // IMMEDIATE takes the write lock before reading, so neither operation can
    // act on state that another process is about to change.
    createRequest: (input: NewRequest) => createRequest.immediate(input),
    runAssignment: () => runAssignment.immediate(),
    close: () => db.close(),
  };
}
