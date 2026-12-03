import { analyzeSource, type FileReport } from './analyze';
import { instrument } from './instrument';

export type Outcome = 'ok' | 'error' | 'loop' | 'assert' | 'hang' | 'unresponsive' | 'syntax';

export interface TraceEvent {
  t: number;
  k: 'enter' | 'exit' | 'throw';
  id: string;
}

export interface RunFailure {
  kind: string;
  error: { name: string; message: string; line: number | null };
  id: string | null;
  stack: string[];
}

export interface SnippetRun {
  report: FileReport;
  outcome: Outcome;
  failure: RunFailure | null;
  events: TraceEvent[];
  logs: string[];
  durationMs: number;
  executed: string[]; // function ids in order of first entry
}

const HARD_TIMEOUT_MS = 6500;

export async function runSnippet(source: string, path = 'snippet.ts'): Promise<SnippetRun> {
  const { report, program } = analyzeSource(source, path, true);
  if (!program) {
    return { report, outcome: 'syntax', failure: null, events: [], logs: [], durationMs: 0, executed: [] };
  }
  const code = instrument(program);

  const result = await new Promise<{
    outcome: Outcome;
    failure: RunFailure | null;
    events: TraceEvent[];
    logs: string[];
    durationMs: number;
  }>((resolve) => {
    const worker = new Worker(new URL('./runner.worker.ts', import.meta.url), { type: 'module' });
    const timer = window.setTimeout(() => {
      worker.terminate();
      resolve({
        outcome: 'unresponsive',
        failure: {
          kind: 'unresponsive',
          error: { name: 'Unresponsive', message: 'The code froze the sandbox and had to be killed.', line: null },
          id: null,
          stack: []
        },
        events: [],
        logs: [],
        durationMs: HARD_TIMEOUT_MS
      });
    }, HARD_TIMEOUT_MS);
    worker.onmessage = (e) => {
      window.clearTimeout(timer);
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      window.clearTimeout(timer);
      worker.terminate();
      resolve({
        outcome: 'error',
        failure: { kind: 'error', error: { name: 'SandboxError', message: e.message, line: null }, id: null, stack: [] },
        events: [],
        logs: [],
        durationMs: 0
      });
    };
    worker.postMessage({ code });
  });

  const executed: string[] = [];
  for (const ev of result.events) if (ev.k === 'enter' && !executed.includes(ev.id)) executed.push(ev.id);

  return { report, ...result, executed };
}
