export const SKILLS = ['api', 'ui', 'data', 'security'] as const;
export type Skill = (typeof SKILLS)[number];

export type Priority = 1 | 2 | 3;

export type UnassignedReason = 'no_matching_skill' | 'no_capacity';

export interface Agent {
  id: string;
  name: string;
  skills: Skill[];
  capacity: number;
}

export interface OpsRequest {
  id: string;
  title: string;
  priority: Priority;
  skill: Skill;
  effortPoints: number;
  /** ISO 8601, UTC */
  createdAt: string;
  assignedAgentId: string | null;
  /** Null when assigned, and also before the first run has looked at the request. */
  unassignedReason: UnassignedReason | null;
}

/** An agent plus the workload derived from its assigned requests. */
export interface AgentWithLoad extends Agent {
  assignedPoints: number;
  remainingCapacity: number;
  assignedRequestIds: string[];
}

export interface RunSummary {
  /** Requests assigned by this run only. Zero when nothing changed. */
  assignedCount: number;
  assigned: { requestId: string; agentId: string }[];
  unassignedIds: string[];
  unassigned: { requestId: string; reason: UnassignedReason }[];
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}
