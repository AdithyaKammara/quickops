import { useState } from 'react';
import type { AgentWithLoad, OpsRequest } from '../../../shared/types.ts';
import { explainReason, formatCreated, points, PRIORITY_LABELS, SKILL_COLOURS, SKILL_LABELS } from '../labels.ts';
import { Button } from './Button.tsx';

const PRIORITY_OPTIONS = [
  { value: 'all', label: 'Any priority' },
  { value: '1', label: 'High' },
  { value: '2', label: 'Medium' },
  { value: '3', label: 'Low' },
];

const ASSIGNMENT_OPTIONS = [
  { value: 'all', label: 'Everything' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'unassigned', label: 'Unassigned' },
];

interface Props {
  agents: AgentWithLoad[];
  requests: OpsRequest[];
}

export function RequestQueue({ agents, requests }: Props) {
  const [priority, setPriority] = useState('all');
  const [assignment, setAssignment] = useState('all');

  const visible = requests.filter(
    (request) =>
      (priority === 'all' || String(request.priority) === priority) &&
      (assignment === 'all' || (request.assignedAgentId !== null) === (assignment === 'assigned')),
  );
  const agentNames = new Map(agents.map((agent) => [agent.id, agent.name]));

  return (
    <section aria-labelledby="queue-heading" className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h2 id="queue-heading" className="text-2xl font-medium tracking-tight">
            All requests
          </h2>
          <p className="text-ink-soft" aria-live="polite">
            {visible.length === requests.length
              ? 'In the order they are processed'
              : `Showing ${visible.length} of ${requests.length}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Filter legend="Priority" options={PRIORITY_OPTIONS} value={priority} onChange={setPriority} />
          <Filter legend="Assignment" options={ASSIGNMENT_OPTIONS} value={assignment} onChange={setAssignment} />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="border-t border-line py-16 text-center">
          <p className="mb-3 text-lg">
            {requests.length === 0 ? 'Add the first request to get started.' : 'No requests match both filters.'}
          </p>
          {requests.length > 0 && (
            <Button
              variant="solid"
              onClick={() => {
                setPriority('all');
                setAssignment('all');
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        // Explicit roles keep table semantics when narrow screens lay rows out as blocks.
        <table role="table" aria-labelledby="queue-heading" className="w-full text-left max-md:block">
          <thead role="rowgroup" className="max-md:sr-only">
            <tr role="row" className="text-ink-soft *:pb-2 *:pr-4 *:font-normal">
              <th role="columnheader" scope="col">Request</th>
              <th role="columnheader" scope="col">Priority</th>
              <th role="columnheader" scope="col">Skill</th>
              <th role="columnheader" scope="col">Effort</th>
              <th role="columnheader" scope="col">Agent</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-md:block">
            {visible.map((request) => (
              <tr
                role="row"
                key={request.id}
                className="border-t border-line align-baseline max-md:flex max-md:flex-wrap max-md:gap-x-5 max-md:gap-y-1.5 max-md:py-4 md:*:py-3 md:*:pr-4"
              >
                <td role="cell" className="max-md:w-full md:w-[40%]">
                  <span className="block font-medium wrap-anywhere">{request.title}</span>
                  <span className="text-[0.9375rem] text-ink-soft">
                    {request.id}, added {formatCreated(request.createdAt)}
                  </span>
                </td>
                <td role="cell" className={request.priority === 1 ? 'font-semibold' : ''}>
                  {PRIORITY_LABELS[request.priority]}
                </td>
                <td role="cell">
                  <span className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`size-3 rounded-[3px] ${SKILL_COLOURS[request.skill]} ${request.skill === 'ui' ? 'inset-ring-[1.5px] inset-ring-ink' : ''}`}
                    />
                    {SKILL_LABELS[request.skill]}
                  </span>
                </td>
                <td role="cell">{points(request.effortPoints)}</td>
                <td role="cell" className="max-md:w-full md:w-[27%]">
                  <Outcome request={request} agentName={agentNames.get(request.assignedAgentId ?? '')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Outcome({ request, agentName }: { request: OpsRequest; agentName: string | undefined }) {
  if (request.assignedAgentId) {
    return (
      <>
        {agentName ?? request.assignedAgentId}{' '}
        {agentName && <span className="text-ink-soft">{request.assignedAgentId}</span>}
      </>
    );
  }
  if (request.unassignedReason) {
    return (
      <>
        <span className="block font-semibold">Unassigned</span>
        {explainReason(request.unassignedReason, request)}
      </>
    );
  }
  return <span className="text-ink-soft">Waiting for a run</span>;
}

interface FilterProps {
  legend: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

function Filter({ legend, options, value, onChange }: FilterProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex rounded-full bg-tint p-1 max-sm:text-[0.9375rem]">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative grid min-h-9 place-items-center rounded-full px-2.5 whitespace-nowrap max-[22rem]:px-1.5 transition-colors has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink motion-reduce:transition-none sm:px-3.5"
          >
            <input
              type="radio"
              name={`filter-${legend}`}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full outline-none"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
