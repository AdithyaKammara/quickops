import type { CSSProperties } from 'react';
import type { AgentWithLoad, OpsRequest } from '../../../shared/types.ts';
import { explainReason, points, SKILL_COLOURS, SKILL_LABELS } from '../labels.ts';

/** More than this and the tray would bury the queue, which lists everything anyway. */
const TRAY_LIMIT = 6;

const heightOf = (effort: number): CSSProperties => ({ height: `calc(var(--point) * ${effort} - 4px)` });

interface Props {
  agents: AgentWithLoad[];
  requests: OpsRequest[];
}

/**
 * Effort is height. Each agent is a well as tall as their capacity, and requests
 * without an agent stand beside the wells at the same scale, so a request that
 * was too big for the space left visibly is.
 */
export function Board({ agents, requests }: Props) {
  const unfit = requests.filter((r) => r.unassignedReason !== null);
  const waiting = requests.filter((r) => r.assignedAgentId === null && r.unassignedReason === null);
  const tray = [...unfit, ...waiting];
  const hidden = tray.length - TRAY_LIMIT;

  return (
    <section aria-label="Board" className="bg-stage">
      <div className="mx-auto grid max-w-6xl items-end gap-x-14 gap-y-10 px-4 pt-10 pb-8 sm:px-8 lg:grid-cols-2">
        <ul className="grid grid-cols-3 items-end gap-3">
          {agents.map((agent) => (
            <li key={agent.id} className="min-w-0">
              <ul
                aria-label={`Requests assigned to ${agent.name}`}
                className="flex flex-col-reverse gap-1 rounded-xl bg-well p-1"
                style={{ height: `calc(var(--point) * ${agent.capacity} + 4px)` }}
              >
                {requests
                  .filter((request) => request.assignedAgentId === agent.id)
                  .map((request) => (
                    <Block key={request.id} request={request} />
                  ))}
                {agent.remainingCapacity > 0 && (
                  <li className="grid grow place-items-center text-center text-sm sm:text-base">
                    {points(agent.remainingCapacity)} free
                  </li>
                )}
              </ul>
              <Caption>
                <span className="block font-semibold">
                  {agent.name} <span className="font-normal">{agent.id}</span>
                </span>
                {agent.skills.map((skill) => SKILL_LABELS[skill]).join(', ')}
              </Caption>
            </li>
          ))}
        </ul>

        {tray.length > 0 && (
          <div>
            <ul aria-label="Requests without an agent" className="grid grid-cols-3 items-end gap-3">
              {tray.slice(0, TRAY_LIMIT).map((request) => (
                <li key={request.id} className="min-w-0">
                  <ul>
                    <Block request={request} />
                  </ul>
                  <Caption>
                    {request.unassignedReason ? explainReason(request.unassignedReason, request) : 'Waiting for a run'}
                  </Caption>
                </li>
              ))}
            </ul>
            {hidden > 0 && <p className="mt-2 text-sm">{hidden} more in the list below</p>}
          </div>
        )}
      </div>
    </section>
  );
}

function Block({ request }: { request: OpsRequest }) {
  return (
    <li
      title={request.title}
      className={`flex flex-col overflow-hidden rounded-lg px-2.5 py-1.5 text-[0.9375rem] leading-tight sm:px-3 ${SKILL_COLOURS[request.skill]}`}
      style={{ ...heightOf(request.effortPoints), viewTransitionName: `block-${request.id}` }}
    >
      <span className="font-semibold">{request.id}</span>
      {/* Phone-width blocks only have room for the ID; the title stays available to screen readers. */}
      <span className={`max-sm:sr-only ${request.effortPoints === 1 ? 'line-clamp-2' : 'line-clamp-4'}`}>
        {request.title}
      </span>
      <span className="sr-only">
        {SKILL_LABELS[request.skill]}, {points(request.effortPoints)}
      </span>
    </li>
  );
}

function Caption({ children }: { children: React.ReactNode }) {
  return <p className="min-h-14 pt-2.5 text-sm leading-snug sm:text-[0.9375rem]">{children}</p>;
}

/** An empty board: pulses while the queue loads, and stands still if loading failed. */
export function BoardPlaceholder({ loading }: { loading: boolean }) {
  return (
    <div aria-hidden="true" className="bg-stage">
      <div className="mx-auto max-w-6xl px-4 pt-10 pb-8 sm:px-8">
        <div className="grid grid-cols-3 items-end gap-3 pb-14 lg:w-[calc(50%-1.75rem)]">
          {[4, 5, 3].map((capacity) => (
            <div key={capacity} className={`rounded-xl bg-well ${loading ? 'motion-safe:animate-pulse' : ''}`} style={heightOf(capacity)} />
          ))}
        </div>
      </div>
    </div>
  );
}
