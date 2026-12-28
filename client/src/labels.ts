import type { OpsRequest, Priority, Skill, UnassignedReason } from '../../shared/types.ts';

export const PRIORITY_LABELS: Record<Priority, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };

export const SKILL_LABELS: Record<Skill, string> = {
  api: 'API',
  ui: 'UI',
  data: 'Data',
  security: 'Security',
};

/** Written out in full so Tailwind can find the class names. */
export const SKILL_COLOURS: Record<Skill, string> = {
  api: 'bg-api',
  ui: 'bg-ui',
  data: 'bg-data',
  security: 'bg-security',
};

export const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

const midSentence: Record<Skill, string> = { api: 'API', ui: 'UI', data: 'data', security: 'security' };

export function explainReason(
  reason: UnassignedReason,
  request: Pick<OpsRequest, 'skill' | 'effortPoints'>,
): string {
  const skill = midSentence[request.skill];
  return reason === 'no_matching_skill'
    ? `Nobody covers ${skill}`
    : `No ${skill} agent had ${points(request.effortPoints)} free`;
}

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const count = (n: number) => WORDS[n] ?? String(n);

/** The page headline: one short sentence for each state that has requests in it. */
export function headlineFor(requests: OpsRequest[]): string[] {
  const placed = requests.filter((r) => r.assignedAgentId !== null).length;
  const unfit = requests.filter((r) => r.unassignedReason !== null).length;
  const waiting = requests.length - placed - unfit;
  const noun = (n: number) => (n === 1 ? 'request' : 'requests');

  if (requests.length === 0) return ['No requests yet.'];
  if (waiting === requests.length) return [`${count(waiting)} ${noun(waiting)} waiting.`];
  if (placed === requests.length) return [`${count(placed)} ${noun(placed)} placed.`, 'Nothing left over.'];
  return [
    `${count(placed)} ${noun(placed)} placed.`,
    [unfit > 0 && `${count(unfit)} didn’t fit.`, waiting > 0 && `${count(waiting)} waiting.`]
      .filter(Boolean)
      .join(' '),
  ];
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
