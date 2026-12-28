import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { OpsRequest, RunSummary } from '../../shared/types.ts';
import { fetchQueue, messageOf, runAssignment, type Queue } from './api.ts';
import { Board, BoardPlaceholder } from './components/Board.tsx';
import { Button } from './components/Button.tsx';
import { NewRequestDialog } from './components/NewRequestDialog.tsx';
import { RequestQueue } from './components/RequestQueue.tsx';
import { headlineFor } from './labels.ts';

/** Applies a state change as a view transition, so blocks travel to their new place. */
function withMovement(update: () => void) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !document.startViewTransition) update();
  else document.startViewTransition(() => flushSync(update));
}

const list = new Intl.ListFormat('en-GB');

function describeRun({ assignedCount, unassignedIds }: RunSummary): string {
  const left = unassignedIds.length;
  if (assignedCount === 0 && left === 0) return 'Nothing to assign. Every request already has an agent.';
  const did = assignedCount === 0 ? 'Nothing new to assign' : `This run assigned ${assignedCount}`;
  return left === 0
    ? `${did}. Every request has an agent.`
    : `${did}. ${list.format(unassignedIds)} ${left === 1 ? 'is' : 'are'} still unassigned.`;
}

export function App() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [adding, setAdding] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await fetchQueue();
      withMovement(() => setQueue(next));
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, []);

  // The first load. Its only synchronous state change is clearing an error that isn't set yet.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => void load(), [load]);

  /** The header buttons work from anywhere on the page, so bring their result into view. */
  const showTop = () => top.current?.scrollIntoView({ block: 'nearest' });

  async function run() {
    setRunning(true);
    setRunError(null);
    setStatus(null);
    try {
      setStatus(describeRun(await runAssignment()));
      showTop();
      // The run is saved by now, so a failed refresh is reported as a load
      // problem rather than a failed run.
      await load();
    } catch (error) {
      setRunError(messageOf(error));
      showTop();
    } finally {
      setRunning(false);
    }
  }

  async function handleCreated(request: OpsRequest) {
    setAdding(false);
    setRunError(null);
    setStatus(`${request.id} added. Run assignment to find it an agent.`);
    showTop();
    await load();
  }

  const waiting = queue?.requests.filter((r) => !r.assignedAgentId && !r.unassignedReason).length ?? 0;
  const hint =
    queue?.requests.length === 0
      ? 'Add the first one and it will show up on the board.'
      : waiting > 0 && `Run assignment to find ${waiting === 1 ? 'it' : 'them'} an agent.`;
  const headline = queue ? headlineFor(queue.requests) : [loadError ? 'The queue didn’t load.' : 'Loading requests…'];

  return (
    <>
      <header className="sticky top-0 z-10 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-8">
          <p className="flex items-center gap-2.5 text-lg font-semibold max-[26rem]:gap-0">
            <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
              <rect x="1" y="13" width="6.5" height="10" rx="1.5" className="fill-data" />
              <rect x="8.75" y="7" width="6.5" height="16" rx="1.5" className="fill-stage" />
              <rect x="16.5" y="1" width="6.5" height="22" rx="1.5" className="fill-api" />
            </svg>
            <span className="max-[26rem]:sr-only">QuickOps</span>
          </p>
          <div className="flex">
            <Button onClick={() => setAdding(true)}>Add request</Button>
            <Button variant="solid" onClick={run} disabled={running || !queue}>
              {running ? 'Running…' : 'Run assignment'}
            </Button>
          </div>
        </div>
      </header>

      <main>
        <div ref={top} className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-6 pb-8 sm:px-8 sm:pt-8">
          <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.04em]">
            {headline.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </h1>
          <p role="status" className="mt-4 min-h-6 text-lg">
            {status ?? hint}
          </p>
          {runError && (
            <Alert title="The assignment didn’t run." detail={runError}>
              <Button onClick={() => setRunError(null)}>Dismiss</Button>
            </Alert>
          )}
          {loadError && queue && (
            <Alert title="This page may be out of date." detail={loadError}>
              <Button onClick={load}>Reload</Button>
            </Alert>
          )}
          {loadError && !queue && (
            <div role="alert" className="-mt-6">
              <p className="mb-5 text-lg">{loadError}</p>
              <Button variant="solid" onClick={load}>
                Try again
              </Button>
            </div>
          )}
        </div>

        {queue ? (
          <>
            <Board agents={queue.agents} requests={queue.requests} />
            <RequestQueue agents={queue.agents} requests={queue.requests} />
          </>
        ) : (
          <BoardPlaceholder loading={!loadError} />
        )}
      </main>

      {adding && <NewRequestDialog onClose={() => setAdding(false)} onCreated={handleCreated} />}
    </>
  );
}

function Alert(props: { title: string; detail: string; children: React.ReactNode }) {
  return (
    <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-alert-tint py-3 pr-2 pl-5">
      <p>
        {props.title && <strong className="font-semibold">{props.title} </strong>}
        {props.detail}
      </p>
      {props.children}
    </div>
  );
}
