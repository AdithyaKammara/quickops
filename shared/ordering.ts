import type { OpsRequest } from './types.ts';

const collator = new Intl.Collator('en', { numeric: true });

/** Numeric-aware, so A2 sorts before A10 and R999 before R1000. */
export const compareIds = (a: string, b: string): number => collator.compare(a, b);

/** Processing order: priority, then createdAt, then ID, all ascending. */
export function compareRequests(
  a: Pick<OpsRequest, 'priority' | 'createdAt' | 'id'>,
  b: Pick<OpsRequest, 'priority' | 'createdAt' | 'id'>,
): number {
  return (
    a.priority - b.priority ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    compareIds(a.id, b.id)
  );
}
