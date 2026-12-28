import { useEffect, useRef } from 'react';
import type { OpsRequest, RunSummary } from '../../../shared/types.ts';
import { explainReason, REASON_LABELS } from '../labels.ts';

export type NoticeContent =
  | { kind: 'run'; summary: RunSummary }
  | { kind: 'created'; request: OpsRequest }
  | { kind: 'error'; message: string };

interface Props {
  content: NoticeContent | null;
  requests: OpsRequest[];
  onDismiss: () => void;
}

export function Notice({ content, requests, onDismiss }: Props) {
  const region = useRef<HTMLDivElement>(null);

  // The header buttons work from anywhere on the page, so bring their result into view.
  useEffect(() => {
    if (content) region.current?.scrollIntoView({ block: 'nearest' });
  }, [content]);

  // The live region stays mounted so screen readers announce what appears in it.
  return (
    <div role="status" className="notice-region" ref={region}>
      {content && (
        <div className={`notice ${content.kind === 'error' ? 'notice-error' : ''}`}>
          <div>
            {content.kind === 'error' && <p>{content.message}</p>}
            {content.kind === 'created' && (
              <p>
                <strong>{content.request.id} added.</strong> Run assignment to give “{content.request.title}” an agent.
              </p>
            )}
            {content.kind === 'run' && <RunResult summary={content.summary} requests={requests} />}
          </div>
          <button type="button" className="button button-quiet" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

function RunResult({ summary, requests }: { summary: RunSummary; requests: OpsRequest[] }) {
  const { assignedCount, unassigned } = summary;
  return (
    <>
      <p>
        <strong>
          {assignedCount === 0
            ? 'Nothing new to assign.'
            : `${assignedCount} ${assignedCount === 1 ? 'request' : 'requests'} assigned.`}
        </strong>{' '}
        {unassigned.length === 0
          ? 'Every request has an agent.'
          : `${unassigned.length} still unassigned:`}
      </p>
      {unassigned.length > 0 && (
        <ul className="reasons">
          {unassigned.map(({ requestId, reason }) => {
            const request = requests.find((r) => r.id === requestId);
            return (
              <li key={requestId}>
                <span className="id">{requestId}</span>{' '}
                {request ? explainReason(reason, request) : REASON_LABELS[reason]}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
