import { describe, expect, it } from 'vitest';
import { planAssignments, type Decision } from '../server/assignment.ts';
import type { Agent, OpsRequest } from '../shared/types.ts';

const agent = (id: string, skills: Agent['skills'], capacity: number): Agent => ({
  id,
  name: id,
  skills,
  capacity,
});

const request = (id: string, overrides: Partial<OpsRequest> = {}): OpsRequest => ({
  id,
  title: `Request ${id}`,
  priority: 2,
  skill: 'api',
  effortPoints: 1,
  createdAt: '2026-11-10T09:00:00.000Z',
  assignedAgentId: null,
  unassignedReason: null,
  ...overrides,
});

/** Compact view of a plan: { R1: 'A1', R2: 'no_capacity' } */
const outcome = (plan: Decision[]) =>
  Object.fromEntries(plan.map((d) => [d.requestId, d.agentId ?? d.reason]));

const apply = (requests: OpsRequest[], plan: Decision[]) =>
  requests.map((r) => {
    const d = plan.find((p) => p.requestId === r.id);
    return d ? { ...r, assignedAgentId: d.agentId, unassignedReason: d.reason } : r;
  });

describe('processing order', () => {
  const order = (requests: OpsRequest[]) =>
    planAssignments([agent('A1', ['api'], 9)], requests).map((d) => d.requestId);

  it('takes priority 1 first, even when it was created last', () => {
    expect(
      order([
        request('R1', { priority: 3 }),
        request('R2', { priority: 2 }),
        request('R3', { priority: 1, createdAt: '2026-11-11T09:00:00.000Z' }),
      ]),
    ).toEqual(['R3', 'R2', 'R1']);
  });

  it('takes the oldest first within a priority, regardless of ID', () => {
    expect(
      order([request('R1', { createdAt: '2026-11-10T09:00:01.000Z' }), request('R2')]),
    ).toEqual(['R2', 'R1']);
  });

  it('falls back to ID, comparing the numbers rather than the text', () => {
    expect(order([request('R1000'), request('R999'), request('R998')])).toEqual([
      'R998',
      'R999',
      'R1000',
    ]);
  });

  it('decides who gets the last of the capacity', () => {
    const plan = planAssignments(
      [agent('A1', ['api'], 2)],
      [request('R1', { effortPoints: 2, priority: 3 }), request('R2', { effortPoints: 2, priority: 1 })],
    );
    expect(outcome(plan)).toEqual({ R2: 'A1', R1: 'no_capacity' });
  });
});

describe('eligibility', () => {
  it('records no_matching_skill when nobody has the skill', () => {
    const plan = planAssignments([agent('A1', ['api', 'ui'], 5)], [request('R1', { skill: 'security' })]);
    expect(outcome(plan)).toEqual({ R1: 'no_matching_skill' });
  });

  it('records no_matching_skill when there are no agents', () => {
    expect(outcome(planAssignments([], [request('R1')]))).toEqual({ R1: 'no_matching_skill' });
  });

  it('records no_capacity when the only skilled agent is too full, ignoring free unskilled agents', () => {
    const plan = planAssignments(
      [agent('A1', ['api'], 2), agent('A2', ['ui'], 9)],
      [request('R1', { effortPoints: 3 })],
    );
    expect(outcome(plan)).toEqual({ R1: 'no_capacity' });
  });

  it('allows effort exactly equal to remaining capacity', () => {
    const plan = planAssignments([agent('A1', ['api'], 3)], [request('R1', { effortPoints: 3 })]);
    expect(outcome(plan)).toEqual({ R1: 'A1' });
  });

  it('shares one capacity across all of an agent’s skills', () => {
    const plan = planAssignments(
      [agent('A1', ['api', 'ui'], 3)],
      [request('R1', { skill: 'api', effortPoints: 2 }), request('R2', { skill: 'ui', effortPoints: 2 })],
    );
    expect(outcome(plan)).toEqual({ R1: 'A1', R2: 'no_capacity' });
  });

  it('still assigns a smaller request after a larger one did not fit', () => {
    const plan = planAssignments(
      [agent('A1', ['api'], 2)],
      [request('R1', { effortPoints: 3, priority: 1 }), request('R2', { effortPoints: 2 })],
    );
    expect(outcome(plan)).toEqual({ R1: 'no_capacity', R2: 'A1' });
  });
});

describe('choosing an agent', () => {
  it('prefers the most remaining capacity, not the lowest ID', () => {
    const plan = planAssignments([agent('A1', ['api'], 3), agent('A2', ['api'], 5)], [request('R1')]);
    expect(outcome(plan)).toEqual({ R1: 'A2' });
  });

  it('breaks ties by lowest agent ID, whatever order agents arrive in', () => {
    const plan = planAssignments(
      [agent('A10', ['api'], 4), agent('A2', ['api'], 4)],
      [request('R1')],
    );
    expect(outcome(plan)).toEqual({ R1: 'A2' });
  });

  it('compares remaining capacity, not total capacity', () => {
    const plan = planAssignments(
      [agent('A1', ['api'], 3), agent('A2', ['api'], 9)],
      [request('R1', { effortPoints: 5, assignedAgentId: 'A2' }), request('R2', { assignedAgentId: 'A2', effortPoints: 2 }), request('R3')],
    );
    expect(outcome(plan)).toEqual({ R3: 'A1' });
  });
});

describe('repeat runs', () => {
  it('never revisits an existing assignment, even for a more urgent request', () => {
    const plan = planAssignments(
      [agent('A1', ['api'], 3)],
      [request('R1', { priority: 3, effortPoints: 3, assignedAgentId: 'A1' }), request('R2', { priority: 1 })],
    );
    expect(outcome(plan)).toEqual({ R2: 'no_capacity' });
  });

  it('does not mutate its inputs', () => {
    const agents = [agent('A2', ['api'], 4), agent('A1', ['api'], 4)];
    const requests = [request('R2'), request('R1')];
    const before = structuredClone({ agents, requests });
    planAssignments(agents, requests);
    expect({ agents, requests }).toEqual(before);
  });

  it('holds its invariants over many generated queues', () => {
    let state = 42; // fixed seed: failures reproduce exactly
    const pick = (n: number) => (state = (state * 48271) % 2147483647) % n;
    const skills = ['api', 'ui', 'data', 'security'] as const;

    for (let round = 0; round < 300; round++) {
      const agents = Array.from({ length: 1 + pick(5) }, (_, i) =>
        agent(`A${i + 1}`, skills.filter(() => pick(2) === 0), pick(8)),
      );
      const requests = Array.from({ length: pick(15) }, (_, i) =>
        request(`R${i + 1}`, {
          priority: (1 + pick(3)) as 1 | 2 | 3,
          skill: skills[pick(4)]!,
          effortPoints: 1 + pick(5),
          createdAt: new Date(Date.UTC(2026, 10, 10, pick(3))).toISOString(),
        }),
      );

      const first = apply(requests, planAssignments(agents, requests));
      const second = apply(first, planAssignments(agents, first));
      expect(second).toEqual(first);

      const shuffled = planAssignments([...agents].reverse(), [...requests].reverse());
      expect(shuffled).toEqual(planAssignments(agents, requests));

      for (const a of agents) {
        const mine = first.filter((r) => r.assignedAgentId === a.id);
        expect(mine.reduce((sum, r) => sum + r.effortPoints, 0)).toBeLessThanOrEqual(a.capacity);
        expect(mine.every((r) => a.skills.includes(r.skill))).toBe(true);
      }
    }
  });
});
