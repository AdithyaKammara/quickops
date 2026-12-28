import { useCallback, useEffect, useState } from 'react';
import type { OpsRequest, RunSummary } from '../../shared/types.ts';
import { fetchQueue, messageOf, runAssignment, type Queue } from './api.ts';
import { AgentRack } from './components/AgentRack.tsx';
import { NewRequestDialog } from './components/NewRequestDialog.tsx';
import { Notice, type NoticeContent } from './components/Notice.tsx';
import { RequestQueue } from './components/RequestQueue.tsx';

export function App() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const [running, setRunning] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setQueue(await fetchQueue());
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, []);

  useEffect(() => void load(), [load]);

  async function run() {
    setRunning(true);
    setNotice(null);
    let summary: RunSummary;
    try {
      summary = await runAssignment();
    } catch (error) {
      setNotice({ kind: 'error', message: `Assignment did not run. ${messageOf(error)}` });
      setRunning(false);
      return;
    }
    // The run is saved by now, so a failed refresh is reported as a load
    // problem rather than a failed run.
    setNotice({ kind: 'run', summary });
    await load();
    setRunning(false);
  }

  function handleCreated(request: OpsRequest) {
    setAdding(false);
    setNotice({ kind: 'created', request });
    void load();
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <h1>QuickOps</h1>
          <div className="actions">
            <button type="button" className="button button-quiet" onClick={() => setAdding(true)}>
              Add request
            </button>
            <button type="button" className="button button-main" onClick={run} disabled={running || !queue}>
              {running ? 'Running…' : 'Run assignment'}
            </button>
          </div>
        </div>
      </header>

      <main>
        {loadError && (
          <div className="notice notice-error" role="alert">
            <p>
              <strong>{queue ? 'The queue below may be out of date.' : 'The queue did not load.'}</strong>{' '}
              {loadError}
            </p>
            <button type="button" className="button button-quiet" onClick={load}>
              Reload queue
            </button>
          </div>
        )}
        <Notice content={notice} requests={queue?.requests ?? []} onDismiss={() => setNotice(null)} />

        {queue ? (
          <>
            <AgentRack agents={queue.agents} requests={queue.requests} />
            <RequestQueue agents={queue.agents} requests={queue.requests} />
          </>
        ) : (
          !loadError && (
            <p className="loading" role="status">
              Loading the queue…
            </p>
          )
        )}
      </main>

      {adding && <NewRequestDialog onClose={() => setAdding(false)} onCreated={handleCreated} />}
    </>
  );
}
