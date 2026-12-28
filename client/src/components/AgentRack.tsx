import type { CSSProperties } from 'react';
import type { AgentWithLoad, OpsRequest } from '../../../shared/types.ts';
import { points, SKILL_LABELS } from '../labels.ts';

interface Props {
  agents: AgentWithLoad[];
  requests: OpsRequest[];
}

/** Each agent is a rack with one slot per capacity point; assigned requests fill the slots they cost. */
export function AgentRack({ agents, requests }: Props) {
  const largest = Math.max(1, ...agents.map((agent) => agent.capacity));

  return (
    <section aria-labelledby="agents-heading">
      <h2 id="agents-heading">Agent capacity</h2>
      <ul className="racks">
        {agents.map((agent) => {
          const mine = requests.filter((request) => request.assignedAgentId === agent.id);
          return (
            <li
              key={agent.id}
              className="rack"
              style={{ '--capacity': agent.capacity, '--share': agent.capacity / largest } as CSSProperties}
            >
              <div className="rack-head">
                <h3>
                  {agent.name} <span className="id">{agent.id}</span>
                </h3>
                <p>
                  {agent.remainingCapacity === 0
                    ? 'Full'
                    : `${agent.remainingCapacity} of ${points(agent.capacity)} free`}
                </p>
              </div>
              <ul className="slots" aria-label={`Requests assigned to ${agent.name}`}>
                {mine.map((request) => (
                  <li
                    key={request.id}
                    className={`slot skill-${request.skill}`}
                    style={{ gridColumn: `span ${request.effortPoints}` }}
                    title={`${request.title}, ${points(request.effortPoints)}`}
                  >
                    {request.id}
                    <span className="visually-hidden">
                      {request.title}, {points(request.effortPoints)}
                    </span>
                  </li>
                ))}
                {Array.from({ length: agent.remainingCapacity }, (_, i) => (
                  <li key={`free-${i}`} className="slot slot-free" aria-hidden="true" />
                ))}
              </ul>
              <p className="rack-skills">
                {agent.skills.map((skill) => (
                  <span key={skill} className={`tag skill-${skill}`}>
                    {SKILL_LABELS[skill]}
                  </span>
                ))}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
