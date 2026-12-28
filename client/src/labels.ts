import type { OpsRequest, Priority, Skill, UnassignedReason } from '../../shared/types.ts';

export const PRIORITY_LABELS: Record<Priority, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };

export const SKILL_LABELS: Record<Skill, string> = {
  api: 'API',
  ui: 'UI',
  data: 'Data',
  security: 'Security',
};

export const REASON_LABELS: Record<UnassignedReason, string> = {
  no_matching_skill: 'No matching skill',
  no_capacity: 'No capacity',
};

export const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

export function explainReason(
  reason: UnassignedReason,
  request: Pick<OpsRequest, 'skill' | 'effortPoints'>,
): string {
  const skill = SKILL_LABELS[request.skill];
  return reason === 'no_matching_skill'
    ? `No agent has the ${skill} skill.`
    : `No agent with the ${skill} skill had ${points(request.effortPoints)} free.`;
}

const utc = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

export const formatCreated = (iso: string) => `${utc.format(new Date(iso))} UTC`;
