import type { AgentWithLoad, ApiErrorBody, OpsRequest, RunSummary } from '../../shared/types.ts';
import type { NewRequest } from '../../shared/validation.ts';

export class ApiError extends Error {
  readonly fields: Record<string, string>;
  constructor(message: string, fields: Record<string, string> = {}) {
    super(message);
    this.fields = fields;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError('Could not reach the server. Check that it is running, then try again.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ApiError(error?.message ?? 'The server is not responding properly. Try again.', error?.fields);
  }
  return body as T;
}

export async function fetchQueue() {
  const [{ agents }, { requests }] = await Promise.all([
    call<{ agents: AgentWithLoad[] }>('/agents'),
    call<{ requests: OpsRequest[] }>('/requests'),
  ]);
  return { agents, requests };
}

export type Queue = Awaited<ReturnType<typeof fetchQueue>>;

export const createRequest = (input: NewRequest) =>
  call<{ request: OpsRequest }>('/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).then((body) => body.request);

export const runAssignment = () => call<RunSummary>('/assignments/run', { method: 'POST' });

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';
