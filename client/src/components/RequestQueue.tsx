import { useState } from 'react';
import type { AgentWithLoad, OpsRequest } from '../../../shared/types.ts';
import { explainReason, formatCreated, points, PRIORITY_LABELS, REASON_LABELS, SKILL_LABELS } from '../labels.ts';

const PRIORITY_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: '1', label: 'High' },
  { value: '2', label: 'Medium' },
  { value: '3', label: 'Low' },
];

const ASSIGNMENT_OPTIONS = [
  { value: 'all', label: 'All' },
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
    <section aria-labelledby="queue-heading">
      <div className="queue-head">
        <div>
          <h2 id="queue-heading">Request queue</h2>
          <p className="hint" aria-live="polite">
            {visible.length === requests.length
              ? `${requests.length} requests, in the order they are processed`
              : `Showing ${visible.length} of ${requests.length} requests`}
          </p>
        </div>
        <div className="filters">
          <Filter legend="Priority" options={PRIORITY_OPTIONS} value={priority} onChange={setPriority} />
          <Filter legend="Assignment" options={ASSIGNMENT_OPTIONS} value={assignment} onChange={setAssignment} />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <p>No requests match these filters.</p>
          <button
            type="button"
            className="button button-quiet"
            onClick={() => {
              setPriority('all');
              setAssignment('all');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        // Explicit roles keep table semantics when narrow screens restyle rows as cards.
        <table role="table" aria-labelledby="queue-heading">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Request</th>
              <th role="columnheader" scope="col">Priority</th>
              <th role="columnheader" scope="col">Skill</th>
              <th role="columnheader" scope="col">Effort</th>
              <th role="columnheader" scope="col">Assignment</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {visible.map((request) => (
              <tr role="row" key={request.id}>
                <td role="cell" className="cell-request">
                  <span className="title">{request.title}</span>
                  <span className="hint">
                    <span className="id">{request.id}</span> created {formatCreated(request.createdAt)}
                  </span>
                </td>
                <td role="cell" className="cell-priority">
                  <span className={`priority priority-${request.priority}`}>
                    <span className="priority-number">{request.priority}</span>
                    {PRIORITY_LABELS[request.priority]}
                  </span>
                </td>
                <td role="cell">
                  <span className={`tag skill-${request.skill}`}>{SKILL_LABELS[request.skill]}</span>
                </td>
                <td role="cell">{points(request.effortPoints)}</td>
                <td role="cell" className="cell-assignment">
                  <Assignment request={request} agentName={agentNames.get(request.assignedAgentId ?? '')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Assignment({ request, agentName }: { request: OpsRequest; agentName: string | undefined }) {
  if (request.assignedAgentId) {
    return (
      <>
        <span className="title">{agentName ?? request.assignedAgentId}</span>{' '}
        {agentName && <span className="id">{request.assignedAgentId}</span>}
      </>
    );
  }
  if (request.unassignedReason) {
    return (
      <>
        <span className="title reason">Unassigned: {REASON_LABELS[request.unassignedReason].toLowerCase()}</span>
        <span className="hint">{explainReason(request.unassignedReason, request)}</span>
      </>
    );
  }
  return <span className="hint">Unassigned, waiting for the next run</span>;
}

interface FilterProps {
  legend: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

function Filter({ legend, options, value, onChange }: FilterProps) {
  return (
    <fieldset className="filter">
      <legend>{legend}</legend>
      <div className="segments">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={`filter-${legend}`}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
