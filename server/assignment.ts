import { compareIds, compareRequests } from '../shared/ordering.ts';
import type { Agent, OpsRequest, UnassignedReason } from '../shared/types.ts';

export type Decision =
  | { requestId: string; agentId: string; reason: null }
  | { requestId: string; agentId: null; reason: UnassignedReason };

/**
 * Decides what happens to every unassigned request. Pure: no database, clock or
 * randomness, and inputs are not mutated, so equal inputs give equal decisions.
 *
 * Already-assigned requests only consume capacity. They never appear in the
 * result, which is what keeps existing assignments fixed across runs.
 */
export function planAssignments(
  agents: readonly Agent[],
  requests: readonly OpsRequest[],
): Decision[] {
  const remaining = new Map(agents.map((agent) => [agent.id, agent.capacity]));
  const free = (agentId: string) => remaining.get(agentId) ?? 0;

  for (const { assignedAgentId, effortPoints } of requests) {
    if (assignedAgentId !== null) {
      remaining.set(assignedAgentId, free(assignedAgentId) - effortPoints);
    }
  }

  return requests
    .filter((request) => request.assignedAgentId === null)
    .sort(compareRequests)
    .map(({ id: requestId, skill, effortPoints }): Decision => {
      const skilled = agents.filter((agent) => agent.skills.includes(skill));
      if (skilled.length === 0) {
        return { requestId, agentId: null, reason: 'no_matching_skill' };
      }

      // Every candidate would spend the same effort, so "most capacity left
      // after assignment" is the same as "most capacity left now".
      const [best] = skilled
        .filter((agent) => free(agent.id) >= effortPoints)
        .sort((a, b) => free(b.id) - free(a.id) || compareIds(a.id, b.id));
      if (!best) {
        return { requestId, agentId: null, reason: 'no_capacity' };
      }

      remaining.set(best.id, free(best.id) - effortPoints);
      return { requestId, agentId: best.id, reason: null };
    });
}
